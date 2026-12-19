import { niceHz } from './niceHz'

/** Where the curve falls 3 dB below 1 kHz and stays there to its end (walking away from 1 kHz), if it does. */
export function rollOffHz(
  away: number[],
  at: (hz: number) => number,
): number | undefined {
  const i = away.findIndex((f) => at(f) <= -3)
  const from = away[i]
  return from !== undefined && away.slice(i).every((f) => at(f) <= -3)
    ? niceHz(from)
    : undefined
}
