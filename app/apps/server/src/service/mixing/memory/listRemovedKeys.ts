import { and, eq } from 'drizzle-orm'

import type { MemoryTarget } from './types'
import { getDatabase } from '../../../db'
import { mixingMemoryRemoved } from '../../../db/schema/mixing-memory'

/** The rows (rowKey) a person deleted or rewrote in this memory: agents may not add them again. */
export function listRemovedKeys(target: MemoryTarget): Set<string> {
  const rows = getDatabase()
    .select({ rowKey: mixingMemoryRemoved.rowKey })
    .from(mixingMemoryRemoved)
    .where(
      and(
        eq(mixingMemoryRemoved.scope, target.scope),
        eq(mixingMemoryRemoved.scopeKey, target.key),
      ),
    )
    .all()
  return new Set(rows.map((row) => row.rowKey))
}
