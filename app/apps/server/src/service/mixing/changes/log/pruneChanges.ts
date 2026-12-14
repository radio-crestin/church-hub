import { lte } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'

/** The log keeps this many changes, the oldest dropped first. */
export const MAX_LOGGED_CHANGES = 20_000
/** Prunes once every this many new changes, not on each. */
const PRUNE_EVERY = 500

/** Drops the changes older than the newest MAX_LOGGED_CHANGES, now and then. */
export function pruneChanges(newestId: number): void {
  if (newestId % PRUNE_EVERY !== 0) return
  getDatabase()
    .delete(mixingChanges)
    .where(lte(mixingChanges.id, newestId - MAX_LOGGED_CHANGES))
    .run()
}
