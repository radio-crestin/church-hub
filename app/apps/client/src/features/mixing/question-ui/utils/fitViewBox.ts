export interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * A viewBox at least `width` × `height` with the drawing centred in it, or
 * larger with `pad` around it when the drawing doesn't fit.
 */
export function fitViewBox(
  box: Box,
  width: number,
  height: number,
  pad: number,
): string {
  const w = Math.max(width, box.maxX - box.minX + 2 * pad)
  const h = Math.max(height, box.maxY - box.minY + 2 * pad)
  const x = (box.minX + box.maxX) / 2 - w / 2
  const y = (box.minY + box.maxY) / 2 - h / 2
  return `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`
}
