import { randomUUID } from 'node:crypto'

import { deletePendingRestore } from './pending/deletePendingRestore'
import { readPendingRestore } from './pending/readPendingRestore'
import { upsertPendingRestore } from './pending/upsertPendingRestore'
import { planMeasurementRouting } from './planMeasurementRouting'
import { refuseClaimedRouting } from './refuseClaimedRouting'
import { refuseRaisesPastGuard } from './refuseRaisesPastGuard'
import { restoreMeasurementRouting } from './restoreMeasurementRouting'
import { restorePendingRouting } from './restorePendingRouting'
import type { RoutingInput } from './types'
import { applyTracked } from '../../changes/applyTracked'
import { mixValueKey } from '../../changes/mixValueKey'
import { sameMixValue } from '../../changes/undo/sameMixValue'
import { MixingInputError } from '../../console/mixingErrors'
import { readMixValues } from '../../console/readMixValues'
import { requireRoom } from '../../rooms/requireRoom'
import type { Speaker } from '../../rooms/types'
import { refuseWhileRecording } from '../../routing/refuseWhileRecording'
import type { MixWriter } from '../../tools/types'
import type { MixParamValue } from '../../types'
import { asChange } from '../asChange'
import { requireConsole } from '../requireConsole'

function routedSpeaker(roomId: string | undefined, speakerId: string) {
  const room = requireRoom(roomId)
  const speaker = room.speakers.find((s) => s.id === speakerId)
  if (!speaker) {
    throw new MixingInputError(
      `No speaker "${speakerId}" in ${room.name}: ${room.speakers.map((s) => s.id).join(', ') || 'none'}`,
    )
  }
  if (!speaker.output) {
    throw new MixingInputError(
      `${speaker.name} has no output yet: set it with room_set_speaker`,
    )
  }
  return {
    room,
    speaker: speaker as Speaker & { output: NonNullable<Speaker['output']> },
  }
}

/**
 * Before a sweep: only the speaker under test plays (planMeasurementRouting),
 * written as ONE change set through the change log, as the user's rule so
 * its mutes pass the safety guard (an agent's level raises never do:
 * refuseRaisesPastGuard), and never while a recording or the playback runs
 * on the console, over routing either has yet to put back, or over a Host FX
 * slot's or a monitor's routing (refuseClaimedRouting). The change set is recorded as pending first, so a
 * measurement interrupted (server stopped, console lost) is put back when
 * the console next connects; a routing
 * an earlier measurement left is put back before. Anything skipped or
 * refused undoes the whole routing. restoreMeasurementRouting(groupId)
 * puts it back after the sweep. A speaker on an audio interface output
 * needs nothing on the console (groupId null).
 */
export async function startMeasurementRouting(
  input: RoutingInput,
  writer: MixWriter,
) {
  const { room, speaker } = routedSpeaker(input.roomId, input.speakerId)
  if (speaker.output.kind === 'usb-interface') {
    return {
      groupId: null,
      playbackChannel: speaker.output.number ?? null,
      note: 'The speaker is on an audio interface output: the test signal plays there, nothing on the console changes.',
    }
  }
  const on = requireConsole(speaker.output.deviceId)
  refuseWhileRecording(on.consoleId)
  const earlier = await restorePendingRouting()
  if (readPendingRestore(on.consoleId)) {
    throw new MixingInputError(
      "The last measurement's test routing could not be put back (the console refused a value): check the console, then measure again",
    )
  }
  const plan = await planMeasurementRouting(room, speaker, on, input)
  const now = await readMixValues(plan.steps.map(asChange))
  const changed = plan.steps.flatMap((step, i) =>
    sameMixValue(now[i] as MixParamValue, step.value)
      ? []
      : [{ step, current: now[i] as MixParamValue }],
  )
  refuseClaimedRouting(
    on.consoleId,
    changed.map((c) => c.step),
  )
  refuseRaisesPastGuard(
    writer,
    changed.map((c) => c.step),
    changed.map((c) => c.current),
  )
  const groupId = randomUUID()
  const pending = {
    consoleId: on.consoleId,
    groupId,
    roomId: room.id,
    speakerId: speaker.id,
  }
  upsertPendingRestore({ ...pending, at: new Date().toISOString() })
  const result = await applyTracked({
    ...writer,
    reason: writer.reason ?? `Measurement routing: ${speaker.name}`,
    groupId,
    userRule: true,
    changes: changed.map((c) => asChange(c.step)),
  }).catch((error: unknown) => {
    deletePendingRestore(on.consoleId)
    throw error
  })
  if (result.skipped.length > 0 || result.failed) {
    const undo = {
      force: false,
      userId: writer.userId ?? null,
      agent: writer.agent ?? null,
    }
    await restoreMeasurementRouting(groupId, undo)
    throw new MixingInputError(
      `The test routing was not written whole, so it was put back: ${[
        ...result.skipped.map(
          (c) =>
            `${mixValueKey(c.change.target, c.change.param)} ${c.skipReason}`,
        ),
        ...(result.failed
          ? [`${result.failed.change.param}: ${result.failed.error}`]
          : []),
      ].join('; ')}`,
    )
  }
  const { steps: _, ...found } = plan
  return {
    groupId,
    ...found,
    changed: result.applied.length,
    ...(earlier && { earlier }),
  }
}
