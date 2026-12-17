import type { MixParamValue } from '../types'

/** Two values a person would call the same: a level within a twentieth of a dB, a frequency within 1 %. */
export function sameMixValue(a: MixParamValue, b: MixParamValue): boolean {
  if (typeof a !== 'number' || typeof b !== 'number') return a === b
  return Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.01)
}
