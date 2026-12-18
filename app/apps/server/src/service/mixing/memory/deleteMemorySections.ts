import { and, eq, inArray } from 'drizzle-orm'

import type { MemoryTarget } from './types'
import { getDatabase } from '../../../db'
import { mixingMemorySections } from '../../../db/schema/mixing-memory'

export function deleteMemorySections(
  target: MemoryTarget,
  headings: string[],
): void {
  if (headings.length === 0) return
  getDatabase()
    .delete(mixingMemorySections)
    .where(
      and(
        eq(mixingMemorySections.scope, target.scope),
        eq(mixingMemorySections.scopeKey, target.key),
        inArray(mixingMemorySections.heading, headings),
      ),
    )
    .run()
}
