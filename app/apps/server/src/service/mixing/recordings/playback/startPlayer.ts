import { framesOf } from './framesOf'
import { trackGains } from './trackGains'
import type { LoopRegion, PlaybackTrack } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'

/**
 * Starts the audio process playing `tracks` into the USB outputs their channels play from (output N-1 is channel N's
 * USB return), from `startMs`, looping `loop`. Answers the rate and the longest track's length.
 */
export async function startPlayer(options: {
  id: string
  deviceId: string
  tracks: PlaybackTrack[]
  startMs: number
  loop: LoopRegion | null
  sampleRate?: number
  paused?: boolean
}): Promise<{ sampleRate: number; frames: number; deviceName: string }> {
  const gains = trackGains(options.tracks)
  const rate = options.sampleRate ?? 48000
  return audioRequest('play.start', {
    id: options.id,
    deviceId: options.deviceId,
    tracks: options.tracks.map((track, i) => ({
      path: track.file,
      output: track.channel - 1,
      gain: gains[i],
    })),
    startFrame: framesOf(options.startMs, rate),
    ...(options.loop && {
      loop: {
        startFrame: framesOf(options.loop.startMs, rate),
        endFrame: framesOf(options.loop.endMs, rate),
      },
    }),
    ...(options.sampleRate && { sampleRate: options.sampleRate }),
    ...(options.paused && { paused: true }),
  })
}
