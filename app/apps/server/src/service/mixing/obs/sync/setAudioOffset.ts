import { moveAudioOffset } from './moveAudioOffset'
import type { ObsRequester } from '../obsRequester'

/**
 * Sets an input's audio sync offset, in whole ms. OBS (libobs `source_output_audio_data`) leaves the sound where it
 * is when the offset leaves exactly 0 while the input plays, until the next change: so 1 ms goes first.
 */
export function setAudioOffset(
  obs: ObsRequester,
  inputName: string,
  offsetMs: number,
): Promise<void> {
  const to = Math.round(offsetMs)
  return moveAudioOffset(obs, inputName, (now) => {
    if (now === to) return null
    return now === 0 ? { through: 1, to } : { to }
  })
}
