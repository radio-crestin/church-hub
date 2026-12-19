import type { MemoryTarget } from './types'
import { getDatabase } from '../../../db'
import { mixingMemoryRemoved } from '../../../db/schema/mixing-memory'

/** Remembers rows a person removed (their rowKey), so no agent adds them again. */
export function upsertRemovedKeys(target: MemoryTarget, keys: string[]): void {
  const removedAt = new Date()
  for (const rowKey of new Set(keys.filter(Boolean))) {
    getDatabase()
      .insert(mixingMemoryRemoved)
      .values({ scope: target.scope, scopeKey: target.key, rowKey, removedAt })
      .onConflictDoNothing()
      .run()
  }
}
