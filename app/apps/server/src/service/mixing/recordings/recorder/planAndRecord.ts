import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { activeRecordings, recordingPositionAt } from './activeRecordings'
import { channelNamesNow } from './channelNamesNow'
import { failedStart } from './failedStart'
import { filesOpened } from './openFiles'
import { pickAudioDevice } from './pickAudioDevice'
import type {
  StartRecordingInput,
  StartRecordingResult,
} from './startRecordingTypes'
import { saveInBackground } from '../../../../db/writeTurns'
import { audioRequest } from '../../audio/audioSidecarClient'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { emitMixingEvent } from '../../mixingEvents'
import type { PlanText } from '../../planText/planText'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { claimSends } from '../../routing/claimSends'
import { planRecordingRouting } from '../../routing/planRecordingRouting'
import { currentConsole } from '../currentConsole'
import { defaultChannel } from '../defaultChannel'
import { diskSpace } from '../diskSpace'
import { getRecording } from '../getRecording'
import { trackFileName } from '../recordingNames'
import { recordingDir, trackPath } from '../recordingPaths'
import { beginTimeline } from '../timeline/beginTimeline'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

type Routed =
  | Extract<StartRecordingResult, { needsRouting: unknown }>
  | { recording: Recording; notes: PlanText[] }

/** 24-bit mono WAV per track. */
const bytesPerSecond = (recording: Recording) =>
  recording.sampleRate * 3 * recording.tracks.length

/**
 * Records every input the console sends over USB as its own track, through the audio process, on the console it
 * holds (startRecording claimed it): plans the USB routing (asking first when it would change, unless decided
 * before), changes it with a restore point the stop puts back, then starts the sound card. Answers once audio comes in.
 */
export async function planAndRecord(
  input: StartRecordingInput,
  caller: ToolCaller,
  claimed: { id: string; name: string; now: Date },
): Promise<StartRecordingResult> {
  const { id, name, now } = claimed
  const { session, key, device: console } = currentConsole()
  const card = await pickAudioDevice(
    session.address.kind,
    key,
    'input',
    input.audioDevice,
  )
  const writer = writerOf(caller, `Recording "${name}"`)
  // In the console's turn, as a monitor's apply: the tracks are claimed before the first write, so neither takes
  // the other's USB send.
  const routed = await inConsoleTurn(async (): Promise<Routed> => {
    const plan = await planRecordingRouting({
      carried: card.channels,
      carriedWhy: card.why,
      chosen: input.channels,
      source: input.source,
      routing: input.routing,
      approve: input.approve,
      remember: input.remember,
    })
    if (plan.needsRouting) return { needsRouting: plan.needsRouting }
    if (plan.tracks.length === 0) {
      throw new MixingConflictError(
        'No USB channel the computer records carries an input: nothing to record. See usb_routing_get.',
      )
    }
    claimSends(
      key,
      id,
      plan.tracks.map((track) => track.usb),
    )

    const recording: Recording = {
      id,
      name,
      status: 'recording',
      device: console,
      room: null,
      sampleRate: card.sampleRate ?? card.device.defaultSampleRate ?? 48000,
      bitDepth: 24,
      durationMs: 0,
      audioInterface: card.device.name,
      audioDeviceId: card.device.id,
      tracks: plan.tracks.map((track) => ({
        index: track.usb,
        input: track.input,
        channels: track.channels,
        channel: defaultChannel(track),
        name: track.name,
        file: trackFileName(track.usb, track.name),
      })),
      missing: plan.missing,
      routing: { before: plan.before, changed: plan.changes },
      channelNames: channelNamesNow(),
      imported: null,
      listen: null,
      error: null,
      startedAt: null,
      pausedAt: null,
      pausedMs: 0,
      droppedFrames: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      notes: [],
    }
    if (plan.changes.length) {
      await applyRoutingWithRestore({
        label: `Recording "${name}"`,
        owner: { kind: 'recording', id },
        recordingId: id,
        changes: plan.changes,
        writer,
      })
    }
    await saveInBackground(() => upsertRecording(recording))
    return { recording, notes: plan.notes }
  })
  if ('needsRouting' in routed) return routed
  const { recording, notes } = routed
  mkdirSync(join(recordingDir(id), 'tracks'), { recursive: true })

  let started: { sampleRate: number; deviceName: string }
  try {
    started = await audioRequest('record.start', {
      id,
      deviceId: card.device.id,
      tracks: recording.tracks.map((track) => ({
        input: track.index - 1,
        path: trackPath(recording, track),
      })),
      sampleRate: recording.sampleRate,
      levelsMs: 100,
    })
  } catch (error) {
    await failedStart(recording, writer, error)
    throw error
  }
  filesOpened(id)
  const startedAt = Date.now()
  activeRecordings.set(id, {
    id,
    consoleKey: key,
    sampleRate: started.sampleRate,
    pausedMs: 0,
    pausedAt: null,
    levels: [],
    frames: 0,
    framesAt: startedAt,
    droppedFrames: 0,
  })
  // Not awaited: reading a whole X32 takes seconds; the capture listens from now and files the scene at 0 ms.
  beginTimeline(id, (epochMs) => recordingPositionAt(id, epochMs)).catch(
    (error) =>
      mixingLogger.warn('The mixer timeline did not start', {
        id,
        error: String(error),
      }),
  )
  await saveInBackground(() =>
    upsertRecording({
      // Read again: it may be paused since.
      ...getRecording(id),
      sampleRate: started.sampleRate,
      startedAt: new Date(startedAt).toISOString(),
      updatedAt: new Date(startedAt).toISOString(),
    }),
  )
  mixingLogger.info('Recording started', {
    id,
    tracks: recording.tracks.length,
    device: started.deviceName,
  })
  emitMixingEvent({ type: 'recordings' })
  const saved = getRecording(id)
  return {
    recording: saved,
    notes,
    disk: diskSpace(bytesPerSecond(saved)),
  }
}
