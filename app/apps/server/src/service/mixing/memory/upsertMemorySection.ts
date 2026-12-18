import type { MemoryTarget, StoredSection } from './types'
import { getDatabase } from '../../../db'
import { mixingMemorySections } from '../../../db/schema/mixing-memory'

export function upsertMemorySection(
  target: MemoryTarget,
  section: StoredSection,
): void {
  const values = { ...section, updatedAt: new Date() }
  getDatabase()
    .insert(mixingMemorySections)
    .values({ ...values, scope: target.scope, scopeKey: target.key })
    .onConflictDoUpdate({
      target: [
        mixingMemorySections.scope,
        mixingMemorySections.scopeKey,
        mixingMemorySections.heading,
      ],
      set: values,
    })
    .run()
}
