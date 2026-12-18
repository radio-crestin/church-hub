import { svgLine } from './svg'
import type { ViewCamera } from './viewCamera'
import { nextPoint } from '../geometry/nextPoint'
import type { Vec3 } from '../types'

/** A line through room points, cut where it passes behind the camera. */
export function line3Svg(
  view: ViewCamera,
  points: Vec3[],
  color: string,
  opts: { dash?: string; width?: number; opacity?: number } = {},
): string {
  const style = {
    stroke: color,
    'stroke-width': opts.width ?? 1.6,
    'stroke-dasharray': opts.dash,
    'stroke-opacity': opts.opacity,
  }
  return points
    .slice(0, -1)
    .map((a, i) => view.segmentOnScreen(a, nextPoint(points, i)))
    .map((s) => (s ? svgLine(s[0], s[1], style) : ''))
    .join('')
}
