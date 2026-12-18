import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { activeRecordings, recordingPositionAt } from './activeRecordings'
import { channelNamesNow } from './channelNamesNow'
import { failedStart } from './failedStart'
import { pickAudioDevice } from './pickAudioDevice'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { emitMixingEvent } from '../../mixingEvents'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { planRecordingRouting } from '../../routing/planRecordingRouting'
import { currentConsole } from '../currentConsole'
import { defaultChannel } from '../defaultChannel'
import { diskSpace } from '../diskSpace'
import { getRecording } from '../getRecording'
import { listRecordings } from '../listRecordings'
import {
  defaultRecordingName,
  newRecordingId,
  trackFileName,
} from '../recordingNames'
import { recordingDir, trackPath } from '../recordingPaths'
import { beginTimeline } from '../timeline/beginTimeline'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

export interface StartRecordingInput {
  name?: string
  routing: 'ask' | 'apply' | 'keep'
  audioDevice?: string
  channels?: number[]
  source: 'channels' | 'sockets'
  approve?: string[]
  remember: boolean
}

type Planned = Awaited<ReturnType<typeof planRecordingRouting>>

export type StartRecordingResult =
  | { needsRouting: NonNullable<Planned['needsRouting']> }
  | {
      recording: Recording
      notes: string[]
      disk: ReturnType<typeof diskSpace>
    }

/** 24-bit mono WAV per track. */
const bytesPerSecond = (recording: Recording) =>
  recording.sampleRate * 3 * recording.tracks.length

/**
 * Records every input the console sends over USB as its own track, through the audio process: plans the USB routing
 * (asking first when it would change, unless decided before), changes it with a restore point the stop puts back,
 * then starts the sound card. Answers once audio comes in.
 */
export async function startRecording(
  input: StartRecordingInput,
  caller: ToolCaller,
): Promise<StartRecordingResult> {
  const running = listRecordings().find((r) => r.status === 'recording')
  if (running) {
    throw new MixingConflictError(
      `"${running.name}" is recording. Stop it first (recording_stop).`,
    )
  }
  const { session, key, device: console } = currentConsole()
  const card = await pickAudioDevice(
    session.address.kind,
    key,
    'input',
    input.audioDevice,
  )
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

  const now = new Date()
  const name = input.name?.trim() || defaultRecordingName(now)
  const id = newRecordingId(console.name, now)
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
    error: null,
    startedAt: null,
    pausedAt: null,
    pausedMs: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    notes: [],
  }
  const writer = writerOf(caller, `Recording "${name}"`)
  if (plan.changes.length) {
    await applyRoutingWithRestore({
      label: `Recording "${name}"`,
      owner: 'recording',
      recordingId: id,
      changes: plan.changes,
      writer,
    })
  }
  upsertRecording(recording)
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
  })
  upsertRecording({
    ...recording,
    sampleRate: started.sampleRate,
    startedAt: new Date(startedAt).toISOString(),
    updatedAt: new Date(startedAt).toISOString(),
  })
  // Not awaited: reading a whole X32 takes seconds; the capture listens from now and files the scene at 0 ms.
  beginTimeline(id, (epochMs) => recordingPositionAt(id, epochMs)).catch(
    (error) =>
      mixingLogger.warn('The mixer timeline did not start', {
        id,
        error: String(error),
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
    notes: plan.notes,
    disk: diskSpace(bytesPerSecond(saved)),
  }
}
