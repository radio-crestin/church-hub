import type { MemoryRow } from './types'

/** The place after every row of the memory: where a new or moved row goes. */
export function nextPosition(rows: MemoryRow[]): number {
  return Math.max(0, ...rows.map((row) => row.position)) + 1
}
