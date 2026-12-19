import { randomUUID } from 'node:crypto'

import {
  type ActiveRingOut,
  activeRingOut,
  holdRingOut,
  releaseRingOut,
} from './activeRingOut'
import { raiseTarget } from './raiseTarget'
import { refuseRingOutNow } from './refuseRingOutNow'
import { intoLabel, micLabel } from './ringOutLabels'
import type { RingOutRecord, RingOutRequest } from './types'
import { writeRingOutNotes } from './writeRingOutNotes'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { emitMixingEvent } from '../../mixingEvents'
import { currentConsole } from '../../recordings/currentConsole'
import { requireRoom } from '../../rooms/requireRoom'
import { takeScene } from '../../scenes/takeSnapshot'
import { ringOut } from '../engine/ringOut'
import { type ConsoleProbe, consoleProbe } from '../probe/consoleProbe'
import { upsertRingOut } from '../store/upsertRingOut'

/** However it goes, a ring-out stops after this long and puts the gain back. */
export const RING_OUT_TIMEOUT_MS = 180_000
/** Time between the analyser frames the run reads. */
const FRAME_MS = 150

/**
 * Starts a ring-out of one mic into one mix on the connected console: refused while a service is live, while a
 * recording, a playback, a measurement or another ring-out runs. Backs the console up, then raises and listens in the
 * background (ringOut); `done` settles once the gain is where it ends, the run is kept and the notes are written.
 * Stopped by stopRingOut, a service going live, the meters going quiet and after RING_OUT_TIMEOUT_MS, each putting
 * the gain back.
 */
export async function startRingOut(
  request: RingOutRequest,
  caller: ToolCaller,
): Promise<ActiveRingOut> {
  await refuseRingOutNow()
  const { device } = currentConsole()
  const room = requireRoom(request.roomId)
  const raise = raiseTarget(request.micChannel, request.into, request.raise)
  const what = `ring-out of ${micLabel(request.micChannel)} into ${intoLabel(request.into)}`
  const record: RingOutRecord = {
    id: randomUUID(),
    consoleId: device.consoleId,
    consoleName: device.name,
    roomId: room.id,
    micChannel: request.micChannel,
    into: request.into,
    raise: request.raise,
    groupId: randomUUID(),
    backupId: null,
    by: { userId: caller.userId, agent: caller.agent },
    result: null,
    startedAt: Date.now(),
    finishedAt: null,
    undoneAt: null,
  }
  const run: ActiveRingOut = {
    record,
    progress: { levelDb: 0, step: null, steps: 0, events: [] },
    controller: new AbortController(),
    done: Promise.resolve(record),
  }
  // Held before the first await below, so a second start can't slip in while this one backs up.
  if (activeRingOut()) await refuseRingOutNow()
  holdRingOut(run)
  let probe: ConsoleProbe
  try {
    const backup = await takeScene({
      kind: 'backup',
      name: `Before the ${what}`,
    })
    record.backupId = backup.id
    probe = await consoleProbe({
      raise,
      output: request.into,
      micStrip: `ch/${String(request.micChannel).padStart(2, '0')}`,
      writer: {
        groupId: record.groupId,
        reason: `R${what.slice(1)}`,
        userId: caller.userId,
        agent: caller.agent,
      },
      frameMs: FRAME_MS,
      onStale: () => run.controller.abort('meters-stale'),
    })
  } catch (error) {
    releaseRingOut(run)
    throw error
  }
  run.progress.levelDb = probe.startDb
  upsertRingOut(record)
  emitMixingEvent({ type: 'ringout' })
  mixingLogger.info('Ring-out started', { id: record.id, what })
  run.done = execute(run, probe, request, caller)
  return run
}

async function execute(
  run: ActiveRingOut,
  probe: ConsoleProbe,
  request: RingOutRequest,
  caller: ToolCaller,
): Promise<RingOutRecord> {
  const { record, progress, controller } = run
  const timer = setTimeout(
    () => controller.abort('timeout'),
    RING_OUT_TIMEOUT_MS,
  )
  try {
    record.result = await ringOut(
      probe,
      { ...request.limits, startDb: probe.startDb },
      {
        signal: controller.signal,
        onProgress: ({ levelDb, step, event }) => {
          progress.levelDb = levelDb
          if (step) {
            progress.step = step
            progress.steps++
          }
          if (event) progress.events.push(event)
          // A service that goes live mid-run must not hear it: the gain goes back at once.
          if (serviceLiveNow()) controller.abort('live')
          emitMixingEvent({ type: 'ringout' })
        },
      },
    )
    record.finishedAt = Date.now()
    upsertRingOut(record)
    writeRingOutNotes(record, caller)
    mixingLogger.info('Ring-out finished', {
      id: record.id,
      stoppedBecause: record.result.stoppedBecause,
      notches: record.result.notches.length,
    })
    return record
  } finally {
    clearTimeout(timer)
    probe.stop()
    releaseRingOut(run)
    emitMixingEvent({ type: 'ringout' })
  }
}
