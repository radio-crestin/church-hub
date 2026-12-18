import { and, eq } from 'drizzle-orm'

import type { MemoryTarget } from './types'
import { getDatabase } from '../../../db'
import {
  mixingMemoryRemoved,
  mixingMemoryRows,
  mixingMemorySections,
} from '../../../db/schema/mixing-memory'

/** Deletes a whole memory (a removed room's): its rows, sections and removed rows. */
export function deleteMemory(target: MemoryTarget): void {
  const db = getDatabase()
  for (const table of [
    mixingMemoryRows,
    mixingMemoryRemoved,
    mixingMemorySections,
  ]) {
    db.delete(table)
      .where(
        and(eq(table.scope, target.scope), eq(table.scopeKey, target.key)),
      )
      .run()
  }
}
