import { getPlayback, setPlayback } from './currentPlayback'
import { startPlayer } from './startPlayer'
import type { LoopRegion, PlaybackState, PlaybackTrack } from './types'
import {
  MixingConflictError,
  MixingInputError,
} from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { emitMixingEvent } from '../../mixingEvents'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { planPlaybackRouting } from '../../routing/planPlaybackRouting'
import { restoreRouting } from '../../routing/restoreRouting'
import { currentConsole } from '../currentConsole'
import { pickAudioDevice } from '../recorder/pickAudioDevice'

/**
 * Plays tracks through the console: switches their channels to the USB returns (with a restore point the stop puts
 * back), then the audio process plays each track out the USB output of its channel.
 */
export async function play(
  options: {
    title: string
    recordingId: string | null
    tracks: PlaybackTrack[]
    startMs?: number
    loop?: LoopRegion | null
    audioDevice?: string
    notes?: string[]
    sampleRate?: number
  },
  caller: ToolCaller,
): Promise<PlaybackState> {
  const running = getPlayback()
  if (running && running.status !== 'stopped') {
    throw new MixingConflictError(
      `"${running.title}" is playing. Stop it first (playback_stop).`,
    )
  }
  if (options.tracks.length === 0)
    throw new MixingInputError('No track to play.')
  const { session, key } = currentConsole()
  const card = await pickAudioDevice(
    session.address.kind,
    key,
    'output',
    options.audioDevice,
  )
  const channels = [...new Set(options.tracks.map((t) => t.channel))].sort(
    (a, b) => a - b,
  )
  const beyond = channels.filter((c) => c > card.channels)
  if (beyond.length) {
    throw new MixingInputError(
      `"${card.device.name}" plays into channels 1-${card.channels}, not ${beyond.join(', ')}.`,
    )
  }
  const routing = await planPlaybackRouting(channels)
  const label = `Playing "${options.title}"`
  const writer = writerOf(caller, label)
  if (routing.changes.length) {
    await applyRoutingWithRestore({
      label,
      owner: 'playback',
      changes: routing.changes,
      writer,
    })
  }
  const id = crypto.randomUUID()
  const loop = options.loop ?? null
  const startMs = options.startMs ?? loop?.startMs ?? 0
  let started: Awaited<ReturnType<typeof startPlayer>>
  try {
    started = await startPlayer({
      id,
      deviceId: card.device.id,
      tracks: options.tracks,
      startMs,
      loop,
      sampleRate: options.sampleRate,
    })
  } catch (error) {
    if (routing.changes.length) await restoreRouting(writer)
    throw error
  }
  const state: PlaybackState = {
    id,
    recordingId: options.recordingId,
    title: options.title,
    status: 'playing',
    positionMs: startMs,
    durationMs: (started.frames / started.sampleRate) * 1000,
    sampleRate: started.sampleRate,
    loop,
    tracks: options.tracks,
    output: { deviceId: card.device.id, deviceName: started.deviceName },
    channels: routing.channels,
    changes: routing.changes,
    notes: [...(options.notes ?? []), ...(routing.notes ?? [])],
    updatedAt: new Date().toISOString(),
  }
  setPlayback(state)
  emitMixingEvent({ type: 'recordings' })
  return state
}
