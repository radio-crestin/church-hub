import type { GainRole } from './gainTypes'

/** A channel's role for its gain, by its name: playback (a backing track, a laptop), a click, or any other source. */
export function gainRole(name: string): GainRole {
  const n = ` ${name.toLowerCase()} `
  if (/click|\bclk\b|metronom/.test(n)) return 'click'
  if (
    /playback|\bpb\b|spotify|walk-?in|laptop|backing ?track|negativ|\busb\b|\bmp3\b/.test(
      n,
    )
  ) {
    return 'playback'
  }
  return 'source'
}
