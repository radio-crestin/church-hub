import { inArray } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingLocks } from '../../../../db/schema'

/** Which of these parameter keys the operator holds. */
export function lockedKeys(keys: string[]): Set<string> {
  if (keys.length === 0) return new Set()
  const rows = getDatabase()
    .select({ key: mixingLocks.paramKey })
    .from(mixingLocks)
    .where(inArray(mixingLocks.paramKey, keys))
    .all()
  return new Set(rows.map((row) => row.key))
}
