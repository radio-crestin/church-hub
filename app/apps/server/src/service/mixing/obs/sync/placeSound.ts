import { setAudioOffset } from './setAudioOffset'
import { heldOffset } from '../hold/heldOffset'
import { soundDelay } from '../hold/soundDelay'
import type { ObsRequester } from '../obsRequester'
import type { SoundOffset } from '../types'

/** Sets a sound's offset in OBS, for how late the sound is by now; returns what it is set to and that delay. */
export async function placeSound(
  obs: ObsRequester,
  sound: SoundOffset,
): Promise<SoundOffset> {
  const { name } = sound
  const delayMs =
    sound.delayMs === undefined ? null : await soundDelay(obs, name)
  const offsetMs = heldOffset(sound, delayMs)
  await setAudioOffset(obs, name, offsetMs)
  return {
    name,
    offsetMs,
    ...(sound.delayMs !== undefined && { delayMs: delayMs ?? sound.delayMs }),
  }
}
