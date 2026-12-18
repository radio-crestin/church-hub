import { round } from './round'

/** Q of a peaking band from its width in octaves. */
export function qFromOctaves(widthOct: number): number {
  const n = Math.max(0.2, widthOct)
  return round(Math.sqrt(2 ** n) / (2 ** n - 1), 2)
}
