import { MAX_RESPONSE_POINTS } from './calibrationLimits'
import { ends } from './ends'
import { geomspace } from './geomspace'
import { interpolate } from './interpolate'
import { round } from './round'
import type { ResponsePoint } from './types'

/** At most 200 [Hz, dB] pairs, log-spaced over the curve's range (all of them when it is short). */
export function downsampleResponse(
  freqs: number[],
  levels: number[],
): ResponsePoint[] {
  if (freqs.length <= MAX_RESPONSE_POINTS) {
    return freqs.map((f, i) => [round(f, 1), round(levels[i] ?? 0, 2)])
  }
  const logFreqs = freqs.map((f) => Math.log10(f))
  return geomspace(...ends(freqs), MAX_RESPONSE_POINTS).map(
    (f): ResponsePoint => [
      round(f, 1),
      round(interpolate(Math.log10(f), logFreqs, levels), 2),
    ],
  )
}
