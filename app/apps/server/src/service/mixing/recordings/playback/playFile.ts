import { basename } from 'node:path'

import { setPlayback } from './currentPlayback'
import { fileAsTrack } from './fileAsTrack'
import { framesOf } from './framesOf'
import { play } from './play'
import type { PlaybackState } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import type { ToolCaller } from '../../mcp/types'

/** Plays one audio file (mixed to mono) into console channels through their USB returns: a test signal, a reference. */
export async function playFile(
  file: string,
  channels: number[],
  options: { loop: boolean; audioDevice?: string },
  caller: ToolCaller,
): Promise<PlaybackState> {
  const sampleRate = 48000
  const track = await fileAsTrack(file, sampleRate)
  const label = basename(file)
  const state = await play(
    {
      title: label,
      recordingId: null,
      tracks: channels.map((channel, i) => ({
        index: i + 1,
        label,
        file: track,
        channel,
        mute: false,
        solo: false,
      })),
      audioDevice: options.audioDevice,
      sampleRate,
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
