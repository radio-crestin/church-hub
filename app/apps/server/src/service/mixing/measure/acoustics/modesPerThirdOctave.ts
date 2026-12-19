import type { PredictedMode } from './types'

/** Third-octave centre frequencies (IEC) across the range modes are predicted in. */
const THIRD_OCTAVES = [
  10, 12.5, 16, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400,
]

/** How many of the modes (sorted by frequency) fall in each third octave, the empty ones left out. */
export function modesPerThirdOctave(modes: PredictedMode[]) {
  return THIRD_OCTAVES.map((centreHz) => {
    const low = centreHz / 2 ** (1 / 6)
    const high = centreHz * 2 ** (1 / 6)
    const inBand = modes.filter((m) => m.freqHz >= low && m.freqHz < high)
    const [first] = inBand
    const last = inBand.at(-1)
    return {
      centreHz,
      count: inBand.length,
      ...(first && last && { fromHz: first.freqHz, toHz: last.freqHz }),
    }
  }).filter((band) => band.count > 0)
}
