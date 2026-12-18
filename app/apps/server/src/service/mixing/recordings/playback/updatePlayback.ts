import { setPlayback } from './currentPlayback'
import { framesOf } from './framesOf'
import type { TrackSetting } from './playRecording'
import { requirePlayback } from './requirePlayback'
import { startPlayer } from './startPlayer'
import { trackGains } from './trackGains'
import type { LoopRegion, PlaybackState } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { emitMixingEvent } from '../../mixingEvents'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { planPlaybackRouting } from '../../routing/planPlaybackRouting'

export interface PlaybackUpdate {
  paused?: boolean
  tracks?: TrackSetting[]
  seekMs?: number
  /** null ends looping. */
  loop?: LoopRegion | null
}

/**
 * Changes the playback while it runs: pause or play on, mute or solo, seek, set or clear the loop (a loop the position
 * is outside of starts at its beginning). A track moved to another channel switches that channel to USB first and
 * plays on from the same spot; one that ran out plays again from the start (or its loop).
 */
export async function updatePlayback(
  update: PlaybackUpdate,
  caller: ToolCaller,
): Promise<PlaybackState> {
  const state = requirePlayback()
  const tracks = state.tracks.map((t) => {
    const s = update.tracks?.find((o) => o.index === t.index)
    return {
      ...t,
      channel: s?.channel ?? t.channel,
      mute: s?.mute ?? t.mute,
      solo: s?.solo ?? t.solo,
    }
  })
  const loop = update.loop === undefined ? state.loop : update.loop
  let positionMs = update.seekMs ?? state.positionMs
  if (
    update.loop &&
    (positionMs < update.loop.startMs || positionMs >= update.loop.endMs)
  ) {
    positionMs = update.loop.startMs
  }
  const remapped = tracks.some((t, i) => t.channel !== state.tracks[i]?.channel)
  let next: PlaybackState = { ...state, tracks, loop, positionMs }

  if (remapped || state.status === 'ended') {
    if (remapped) {
      const channels = [...new Set(tracks.map((t) => t.channel))]
      const routing = await planPlaybackRouting(channels)
      const label = `Playing "${state.title}"`
      if (routing.changes.length) {
        await applyRoutingWithRestore({
          label,
          owner: 'playback',
          changes: routing.changes,
          writer: writerOf(caller, label),
        })
      }
      next = {
        ...next,
        channels: [...new Set([...state.channels, ...routing.channels])],
        changes: [...state.changes, ...routing.changes],
      }
    }
    if (state.status !== 'ended')
      await audioRequest('play.stop', { id: state.id })
    const restart =
      state.status === 'ended' && update.seekMs === undefined
        ? (loop?.startMs ?? 0)
        : positionMs
    const paused = update.paused ?? state.status === 'paused'
    const id = crypto.randomUUID()
    await startPlayer({
      id,
      deviceId: state.output.deviceId,
      tracks,
      startMs: restart,
      loop,
      sampleRate: state.sampleRate,
      paused,
    })
    next = {
      ...next,
      id,
      positionMs: restart,
      status: paused ? 'paused' : 'playing',
    }
  } else {
    const rate = state.sampleRate
    const { positionFrame } = await audioRequest<{ positionFrame: number }>(
      'play.update',
      {
        id: state.id,
        ...(update.paused !== undefined && { paused: update.paused }),
        ...(update.tracks && { gains: trackGains(tracks) }),
        ...((update.seekMs !== undefined ||
          positionMs !== state.positionMs) && {
          seekFrame: framesOf(positionMs, rate),
        }),
        ...(update.loop !== undefined && {
          loop: update.loop && {
            startFrame: framesOf(update.loop.startMs, rate),
            endFrame: framesOf(update.loop.endMs, rate),
          },
        }),
      },
    )
    const paused = update.paused ?? state.status === 'paused'
    next = {
      ...next,
      positionMs: (positionFrame / rate) * 1000,
      status: paused ? 'paused' : 'playing',
    }
  }
  next.updatedAt = new Date().toISOString()
  setPlayback(next)
  emitMixingEvent({ type: 'recordings' })
  return next
}
