import { and, asc, eq } from 'drizzle-orm'

import type { MemoryTarget, StoredSection } from './types'
import { getDatabase } from '../../../db'
import { mixingMemorySections } from '../../../db/schema/mixing-memory'

/** What people wrote in this memory besides rows, in their order. */
export function listMemorySections(target: MemoryTarget): StoredSection[] {
  return getDatabase()
    .select()
    .from(mixingMemorySections)
    .where(
      and(
        eq(mixingMemorySections.scope, target.scope),
        eq(mixingMemorySections.scopeKey, target.key),
      ),
    )
    .orderBy(asc(mixingMemorySections.position))
    .all()
    .map((section) => ({
      heading: section.heading,
      kind: section.kind as StoredSection['kind'],
      text: section.text,
      notes: section.notes,
      editedOn: section.editedOn,
      dataHash: section.dataHash,
      position: section.position,
    }))
}
