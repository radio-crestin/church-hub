import { round } from './round'

/** 1/6-octave frequencies from 20 Hz to 20 kHz: the grid a response is read on. */
export const SIXTH_OCTAVE_HZ: number[] = Array.from({ length: 61 }, (_, i) =>
  round(20 * 2 ** (i / 6), 1),
)

/** Octave bands a report gives levels for. */
export const OCTAVE_BANDS_HZ = [
  63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
]
