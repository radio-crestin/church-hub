import type { FoundTable } from './types'

/** The first of the tables with the most rows. */
export function firstLongest(found: FoundTable[]): FoundTable {
  return found.reduce((best, table) =>
    table.rows.length > best.rows.length ? table : best,
  )
}
