import { labelSvg } from './labelSvg'
import { line3Svg } from './line3Svg'
import { add } from './vector'
import type { ViewCamera } from './viewCamera'
import { SUGGESTION_COLOR } from '../overlay/overlayScales'
import type { RoomOverlay } from '../overlay/overlayTypes'

const SEGMENTS = 32
const RADIUS_M = 0.16

/** Where the placement advice would put a seat or a sub: a green ring with a line down to the floor and its label. */
export function suggestionsSvg(
  view: ViewCamera,
  suggestions: NonNullable<RoomOverlay['suggestions']>,
  k: number,
): string {
  return suggestions
    .map(({ position, label }) => {
      const ring = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
        const a = (i / SEGMENTS) * Math.PI * 2
        return add(position, { x: Math.cos(a), y: Math.sin(a), z: 0 }, RADIUS_M)
      })
      const at = view.project(position)
      return (
        line3Svg(view, [{ ...position, z: 0 }, position], SUGGESTION_COLOR, {
          opacity: 0.7,
          dash: '5 4',
          width: 1.2,
        }) +
        line3Svg(view, ring, SUGGESTION_COLOR, { width: 3 }) +
        (at
          ? labelSvg(
              label,
              at.x,
              at.y - 16 * k,
              Math.round(12 * k),
              SUGGESTION_COLOR,
            )
          : '')
      )
    })
    .join('')
}
