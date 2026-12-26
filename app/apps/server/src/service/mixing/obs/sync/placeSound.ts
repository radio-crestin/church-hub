import { mixIsAway } from './mixIsAway'
import { setAudioOffset } from './setAudioOffset'
import { heldOffset, STEP_MS } from '../hold/heldOffset'
import { soundDelay } from '../hold/soundDelay'
import type { ObsRequester } from '../obsRequester'
import type { SoundOffset } from '../types'

/**
 * Sets a sound's offset in OBS, for how late the sound is by now; returns what it is set to and that delay. A mix that
 * is not in OBS now gets it when it comes back (createObsFeed).
 */
export async function placeSound(
  obs: ObsRequester,
  sound: SoundOffset,
): Promise<SoundOffset> {
  const { name } = sound
  if (await mixIsAway(obs, name)) return sound
  const delayMs =
    sound.delayMs === undefined ? null : await soundDelay(obs, name)
  const then = {
    offsetMs: Math.round(sound.offsetMs),
    delayMs: sound.delayMs ?? delayMs,
  }
  const now = { offsetMs: heldOffset(sound, delayMs), delayMs }
  // A smaller change is only how near the delay is known: an undo puts back just what was there.
  const same = Math.abs(now.offsetMs - then.offsetMs) < STEP_MS
  const set = same ? then : now
  await setAudioOffset(obs, name, set.offsetMs)
  return {
    ...sound,
    offsetMs: set.offsetMs,
    ...(sound.delayMs !== undefined && { delayMs: set.delayMs }),
  }
}
