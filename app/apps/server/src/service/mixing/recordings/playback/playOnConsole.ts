import { setPlayback } from './currentPlayback'
import { PLAYBACK_OWNER } from './playbackOwner'
import { startPlayer } from './startPlayer'
import type { LoopRegion, PlaybackState, PlaybackTrack } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { emitMixingEvent } from '../../mixingEvents'
import type { PlanText } from '../../planText/planText'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { planPlaybackRouting } from '../../routing/planPlaybackRouting'
import { refuseHeldRouting } from '../../routing/refuseHeldRouting'
import { restoreRouting } from '../../routing/restoreRouting'
import type { ConsoleKind } from '../../types'
import { pickAudioDevice } from '../recorder/pickAudioDevice'

export interface PlayOptions {
  title: string
  recordingId: string | null
  tracks: PlaybackTrack[]
  startMs?: number
  loop?: LoopRegion | null
  audioDevice?: string
  notes?: PlanText[]
  sampleRate?: number
  /** Stops what plays now first, in place of being refused for it. */
  replaces?: boolean
}

/**
 * Switches the tracks' channels to their USB returns (with a restore point the stop puts back) and starts the audio
 * process playing each track out the USB output of its channel; a player that doesn't start puts the routing back.
 */
export async function playOnConsole(
  options: PlayOptions,
  caller: ToolCaller,
  kind: ConsoleKind,
  key: string,
): Promise<PlaybackState> {
  const card = await pickAudioDevice(kind, key, 'output', options.audioDevice)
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
  await refuseHeldRouting(routing.changes, channels)
  const label = `Playing "${options.title}"`
  const writer = writerOf(caller, label)
  if (routing.changes.length) {
    await applyRoutingWithRestore({
      label,
      owner: PLAYBACK_OWNER,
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
    if (routing.changes.length) await restoreRouting(writer, PLAYBACK_OWNER)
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
    output: {
      deviceId: card.device.id,
      deviceName: started.deviceName,
      channels: card.channels,
    },
    channels: routing.channels,
    changes: routing.changes,
    notes: [...(options.notes ?? []), ...(routing.notes ?? [])],
    updatedAt: new Date().toISOString(),
  }
  setPlayback(state)
  emitMixingEvent({ type: 'recordings' })
  return state
}
