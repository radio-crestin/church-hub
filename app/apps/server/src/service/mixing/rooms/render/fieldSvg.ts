import { svgPolygon } from './svg'
import type { ViewCamera } from './viewCamera'
import type { RoomOverlay } from '../overlay/overlayTypes'

/** The bass view's floor sheet at listening height: one translucent cell per grid point, in its colour. */
export function fieldSvg(
  view: ViewCamera,
  field: NonNullable<RoomOverlay['field']>,
): string {
  const { step, z } = field
  const h = step / 2
  return field.points
    .map(([x, y], i) => {
      const color = field.colors[i]
      const cell = view.polygonOnScreen([
        { x: x - h, y: y - h, z },
        { x: x + h, y: y - h, z },
        { x: x + h, y: y + h, z },
        { x: x - h, y: y + h, z },
      ])
      return cell && color
        ? svgPolygon(cell.pts, {
            fill: color,
            'fill-opacity': 0.82,
            stroke: color,
            'stroke-opacity': 0.82,
            'stroke-width': 0.5,
          })
        : ''
    })
    .join('')
}
