import { setPlayback } from './currentPlayback'
import { framesOf } from './framesOf'
import { play } from './play'
import type { PlaybackState } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import type { ToolCaller } from '../../mcp/types'

/** Plays one mono WAV into console channels through their USB returns, looping it whole when asked. */
export async function playTrackInto(
  track: { file: string; title: string; sampleRate: number },
  channels: number[],
  options: { loop: boolean; audioDevice?: string },
  caller: ToolCaller,
): Promise<PlaybackState> {
  const state = await play(
    {
      title: track.title,
      recordingId: null,
      tracks: channels.map((channel, i) => ({
        index: i + 1,
        label: track.title,
        file: track.file,
        channel,
        mute: false,
        solo: false,
      })),
      audioDevice: options.audioDevice,
      sampleRate: track.sampleRate,
    },
    caller,
  )
  if (!options.loop) return state
  const loop = { startMs: 0, endMs: state.durationMs }
  await audioRequest('play.update', {
    id: state.id,
    loop: { startFrame: 0, endFrame: framesOf(loop.endMs, state.sampleRate) },
  })
  const looping = { ...state, loop }
  setPlayback(looping)
  return looping
}
