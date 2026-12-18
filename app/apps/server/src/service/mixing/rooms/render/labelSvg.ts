import { INK } from './renderColors'
import { svgText } from './svg'

/** A name centred on (x, y), in a white halo so it reads over anything. */
export function labelSvg(
  text: string,
  x: number,
  y: number,
  size = 13,
  color = INK,
): string {
  return svgText(
    text,
    { x, y },
    {
      'font-size': size,
      fill: color,
      'text-anchor': 'middle',
      stroke: '#ffffff',
      'stroke-opacity': 0.85,
      'stroke-width': size / 3,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke',
    },
  )
}
