import type { MemoryRow } from './types'

/** Written or rewritten by a person: agents leave it alone. */
export function isPersonRow(row: MemoryRow): boolean {
  return row.author === 'user' || row.editedOn !== null
}
