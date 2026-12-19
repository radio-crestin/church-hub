import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { LoopCard } from './loopAudioDevice'
import { audioRequest } from '../audio/audioSidecarClient'
import { mixingLogger } from '../logger'
import { emitMixingEvent } from '../mixingEvents'
import { currentConsole } from '../recordings/currentConsole'
import { getRecording } from '../recordings/getRecording'
import { activeRecordings } from '../recordings/recorder/activeRecordings'
import { failedStart } from '../recordings/recorder/failedStart'
import { finishRecording } from '../recordings/recorder/finishRecording'
import { newRecordingId, trackFileName } from '../recordings/recordingNames'
import { recordingDir, trackPath } from '../recordings/recordingPaths'
import type { ListenTake, Recording } from '../recordings/types'
import { upsertRecording } from '../recordings/upsertRecording'
import { claimRouting } from '../routing/claimRouting'
import { releaseRouting } from '../routing/releaseRouting'
import type { MixWriter } from '../tools/types'

export interface LoopRecording {
  id: string
  /** Stops it and keeps it: done, its length from the frames written, the console free again. */
  stop: () => Promise<Recording>
}

/**
 * Records what a listen hears as a recording of its own: the loop's USB sends, one track each, routing kept as it is.
 * It holds the console as any recording does (a multitrack recording or the playback refuses it, and it them), and
 * answers once audio comes in, so the listen's meter window matches the take.
 */
export async function startLoopRecording(opts: {
  card: LoopCard
  name: string
  take: ListenTake
  writer: MixWriter
}): Promise<LoopRecording> {
  const { card, name, take, writer } = opts
  const { key, device: console } = currentConsole()
  const now = new Date()
  const id = newRecordingId(console.name, now)
  const owner = { kind: 'recording', id } as const
  const { usbSends, channels } = take.loop
  claimRouting(key, { ...owner, name, sends: usbSends })
  const side = (i: number) =>
    usbSends.length === 2 ? (i === 0 ? ' L' : ' R') : ''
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
    tracks: usbSends.map((usb, i) => {
      const channel = channels[i] ?? channels[0] ?? usb
      const trackName = `Solo loop${side(i)}`
      return {
        index: usb,
        input: `Ch ${channel}`,
        channels: [channel],
        channel,
        name: trackName,
        file: trackFileName(usb, trackName),
      }
    }),
    missing: null,
    routing: { before: null, changed: [] },
    channelNames: {},
    imported: null,
    listen: take,
    error: null,
    startedAt: null,
    pausedAt: null,
    pausedMs: 0,
    droppedFrames: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    notes: [],
  }
  try {
    upsertRecording(recording)
    mkdirSync(join(recordingDir(id), 'tracks'), { recursive: true })
    const started = await audioRequest<{ sampleRate: number }>('record.start', {
      id,
      deviceId: card.device.id,
      tracks: recording.tracks.map((track) => ({
        input: track.index - 1,
        path: trackPath(recording, track),
      })),
      ...(card.sampleRate && { sampleRate: card.sampleRate }),
      levelsMs: 0,
    })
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
    upsertRecording({
      ...recording,
      sampleRate: started.sampleRate,
      startedAt: new Date(startedAt).toISOString(),
    })
  } catch (error) {
    await failedStart(recording, writer, error)
    releaseRouting(owner)
    throw error
  }
  mixingLogger.info('Listen take started', { id, tracks: usbSends })
  emitMixingEvent({ type: 'recordings' })
  return {
    id,
    stop: async () => {
      // Someone stopped it already (recording_stop): it is kept as they left it.
      if (!activeRecordings.has(id)) return getRecording(id)
      const { frames, droppedFrames } = await audioRequest<{
        frames: number
        droppedFrames: number
      }>('record.stop', { id })
      return finishRecording(id, { frames, droppedFrames }, writer)
    },
  }
}
