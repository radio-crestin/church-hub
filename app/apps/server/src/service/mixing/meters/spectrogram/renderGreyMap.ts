import { encodeGreyPng } from './encodeGreyPng'
import { luminance } from './luminance'

/**
 * A heat map in greys: one column per moment, one row per band or strip,
 * the first row at the top; each cell `cellWidth` × `cellHeight` pixels.
 */
export function renderGreyMap(
  columns: number[][],
  cellWidth: number,
  cellHeight: number,
): { png: Buffer; width: number; height: number } {
  const rows = columns[0]?.length ?? 0
  const width = Math.max(1, columns.length * cellWidth)
  const height = Math.max(1, rows * cellHeight)
  const pixels = new Uint8Array(width * height)
  columns.forEach((column, x) => {
    column.forEach((db, row) => {
      const grey = luminance(db)
      for (let dy = 0; dy < cellHeight; dy++) {
        const start = (row * cellHeight + dy) * width + x * cellWidth
        pixels.fill(grey, start, start + cellWidth)
      }
    })
  })
  return { png: encodeGreyPng(width, height, pixels), width, height }
}
