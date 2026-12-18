import type { RoomItem } from '../types'

/** Whether two plan selections name the same speaker or mic position. */
export const sameItem = (a: RoomItem | null, b: RoomItem | null) =>
  a !== null && b !== null && a.kind === b.kind && a.id === b.id
