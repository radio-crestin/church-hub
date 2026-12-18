export const MIN_HZ = 20
export const MAX_HZ = 20000
/** The chart's level range, like a console's EQ: ±15 dB. */
export const MAX_DB = 15
/** Where the correction curve is drawn: 1/24 octave from 20 Hz to 20 kHz. */
export const CHART_FREQS = Array.from(
  { length: Math.round(Math.log2(MAX_HZ / MIN_HZ) * 24) + 1 },
  (_, i) => MIN_HZ * 2 ** (i / 24),
)
export const GRID_HZ = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
export const GRID_DB = [-12, -6, 0, 6, 12]
