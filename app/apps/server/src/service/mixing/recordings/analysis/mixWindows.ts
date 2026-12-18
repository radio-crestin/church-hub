import { toDb } from './toDb'
import type { TrackLevels } from './types'

/** The mix's loudness per window: the tracks' power added up. */
export function mixWindows(
  tracks: Pick<TrackLevels, 'windows'>[],
): Float32Array {
  const length = Math.max(0, ...tracks.map((t) => t.windows.length))
  const mix = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    let power = 0
    for (const t of tracks) {
      if (i < t.windows.length) power += 10 ** ((t.windows[i] as number) / 10)
    }
    mix[i] = toDb(Math.sqrt(power))
  }
  return mix
}
