import { ballSvg } from './ballSvg'
import { line3Svg } from './line3Svg'
import type { ViewCamera } from './viewCamera'
import { reflectionColor } from '../overlay/overlayScales'
import type { RoomOverlay } from '../overlay/overlayTypes'

/** A speaker's reflection paths over everything: speaker → reflection points (dots) → mic position, first order solid, later ones dashed. */
export function reflectionsSvg(
  view: ViewCamera,
  reflections: NonNullable<RoomOverlay['reflections']>,
): string {
  const { from, to, paths } = reflections
  return paths
    .map((path) => {
      const color = reflectionColor(path.order)
      return (
        line3Svg(view, [from, ...path.reflectionPoints, to], color, {
          dash: path.order > 1 ? '9 5' : undefined,
          width: 2,
        }) +
        path.reflectionPoints.map((p) => ballSvg(view, p, 0.05, color)).join('')
      )
    })
    .join('')
}
