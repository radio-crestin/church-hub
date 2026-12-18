import type { Point2 } from '../types'

/** A pointer's place in the SVG's own units (metres on a room plan). */
export function svgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): Point2 {
  const matrix = svg.getScreenCTM()
  if (!matrix) return { x: 0, y: 0 }
  const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
  return { x: point.x, y: point.y }
}
