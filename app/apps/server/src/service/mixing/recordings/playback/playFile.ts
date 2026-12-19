import { basename } from 'node:path'

import { fileAsTrack } from './fileAsTrack'
import { playTrackInto } from './playTrackInto'
import type { PlaybackState } from './types'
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
  return playTrackInto(
    { file: track, title: basename(file), sampleRate },
    channels,
    options,
    caller,
  )
}
