import { modesPerThirdOctave } from './modesPerThirdOctave'
import type { Prediction } from './types'

/** Modes listed one by one; the rest are counted per third octave. */
const MODES_LISTED = 20

/**
 * acoustics.predict's answer sized for an agent: a big or non-rectangular
 * room has hundreds of modes, which would bury the speakers, positions and
 * placement advice. Those come first, then the modes: the lowest ones and a
 * count per third octave, or every one with `allModes`.
 */
export function summarizePrediction(
  prediction: Prediction,
  allModes: boolean,
): Record<string, unknown> {
  const { modes, ...rest } = prediction
  const sorted = [...modes].sort((a, b) => a.freqHz - b.freqHz)
  const first = [
    'room',
    'speakers',
    'predictedPositions',
    'placement',
    'stereoTriangle',
    'note',
  ].filter((key) => key in rest)
  const ordered = Object.fromEntries([
    ...first.map((key) => [key, rest[key]]),
    ...Object.entries(rest).filter(([key]) => !first.includes(key)),
  ])
  if (allModes || sorted.length <= MODES_LISTED) {
    return { ...ordered, modes: sorted }
  }
  return {
    ...ordered,
    modes: {
      total: sorted.length,
      lowest: sorted.slice(0, MODES_LISTED),
      perThirdOctave: modesPerThirdOctave(sorted),
      more: 'Every mode, with its pressure at each mic position: call again with allModes: true.',
    },
  }
}
