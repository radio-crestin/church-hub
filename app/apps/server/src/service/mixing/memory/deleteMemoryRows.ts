import { inArray } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingMemoryRows } from '../../../db/schema/mixing-memory'

export function deleteMemoryRows(ids: number[]): void {
  if (ids.length === 0) return
  getDatabase()
    .delete(mixingMemoryRows)
    .where(inArray(mixingMemoryRows.id, ids))
    .run()
}
