import type { Surface } from '../types'

/** A surface's height, or its range when it slopes: "2.40 m", "2.40–3.40 m". */
export function heightText(s: Surface): string {
  const zs = s.points.map((p) => p.z)
  const [lo, hi] = [Math.min(...zs), Math.max(...zs)]
  return hi - lo < 0.02
    ? `${lo.toFixed(2)} m`
    : `${lo.toFixed(2)}–${hi.toFixed(2)} m`
}
