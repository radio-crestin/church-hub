import type { Alignment } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/**
 * Lines up `b` against `a` (same rate) by normalised cross-correlation within ±maxLagMs: the lag where they match
 * best, and its sign (negative: one is upside down). Runs in the analysis worker: seconds of audio at every lag is
 * a lot of CPU for the server's own thread.
 */
export function alignSignals(
  a: Float32Array,
  b: Float32Array,
  sampleRate: number,
  maxLagMs: number,
): Alignment {
  const maxLag = Math.round((maxLagMs * sampleRate) / 1000)
  const n = Math.min(a.length, b.length) - 2 * maxLag
  if (n < sampleRate * 0.1) {
    throw new MixingInputError(
      'Too short to line up: give at least a few hundred milliseconds where both play.',
    )
  }
  let energyA = 0
  let energyB = 0
  for (let i = maxLag; i < maxLag + n; i++) {
    energyA += (a[i] ?? 0) ** 2
    energyB += (b[i] ?? 0) ** 2
  }
  if (energyA === 0 || energyB === 0)
    throw new MixingInputError('One of the two is silent there.')
  let bestLag = 0
  let best = 0
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = maxLag; i < maxLag + n; i++)
      sum += (a[i] ?? 0) * (b[i + lag] ?? 0)
    if (Math.abs(sum) > Math.abs(best)) {
      best = sum
      bestLag = lag
    }
  }
  const correlation = best / Math.sqrt(energyA * energyB)
  return {
    delayMs: Math.round((bestLag / sampleRate) * 1000 * 100) / 100,
    lagSamples: bestLag,
    inverted: correlation < 0,
    correlation: Math.round(Math.abs(correlation) * 100) / 100,
  }
}
