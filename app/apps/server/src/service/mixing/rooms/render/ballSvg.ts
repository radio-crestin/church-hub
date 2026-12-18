import { svgCircle } from './svg'
import type { ViewCamera } from './viewCamera'
import type { Vec3 } from '../types'

/** A sphere as a disc of its size on the picture (never under 2 px). */
export function ballSvg(
  view: ViewCamera,
  p: Vec3,
  radiusM: number,
  color: string,
): string {
  const at = view.project(p)
  if (!at) return ''
  return svgCircle(at, Math.max(2, (radiusM * view.f) / at.depth), {
    fill: color,
  })
}
