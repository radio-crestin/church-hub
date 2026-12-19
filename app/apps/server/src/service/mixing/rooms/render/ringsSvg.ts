import { labelSvg } from './labelSvg'
import { line3Svg } from './line3Svg'
import type { ViewCamera } from './viewCamera'
import type { RoomOverlay } from '../overlay/overlayTypes'

const SEGMENTS = 64
/** Just above the floor, so the ring shows over it. */
const RING_Z = 0.02

/** Each speaker's critical distance as a dashed ring on the floor, named at its nearest point to the camera. */
export function ringsSvg(
  view: ViewCamera,
  rings: NonNullable<RoomOverlay['rings']>,
  k: number,
): string {
  return rings
    .map((ring) => {
      const pts = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
        const a = (i / SEGMENTS) * Math.PI * 2
        return {
          x: ring.center.x + Math.cos(a) * ring.radiusM,
          y: ring.center.y + Math.sin(a) * ring.radiusM,
          z: RING_Z,
        }
      })
      const nearest = pts
        .map((p) => view.project(p))
        .filter((p) => p !== null)
        .sort((a, b) => a.depth - b.depth)[0]
      return (
        line3Svg(view, pts, ring.color, {
          opacity: 0.9,
          dash: '8 5',
          width: 2,
        }) +
        (nearest
          ? labelSvg(
              ring.label,
              nearest.x,
              nearest.y + 14 * k,
              Math.round(12 * k),
              ring.color,
            )
          : '')
      )
    })
    .join('')
}
