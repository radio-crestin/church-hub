import { and, count, eq, gt, inArray, notLike } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'

/**
 * How many changes people made on a mixer since `since` (Unix ms): by hand
 * in Church Hub, on the console itself, or by an agent. The scene and song
 * layers' automation and undos don't count: they are not edits of the base.
 */
export function countEditsSince(mixerId: string, since: number): number {
  const row = getDatabase()
    .select({ n: count() })
    .from(mixingChanges)
    .where(
      and(
        eq(mixingChanges.mixerId, mixerId),
        eq(mixingChanges.status, 'applied'),
        inArray(mixingChanges.source, ['operator', 'console', 'ai']),
        gt(mixingChanges.createdAt, new Date(since)),
        // Its name, console or room isn't its sound.
        notLike(mixingChanges.paramKey, 'mixer:%'),
      ),
    )
    .get()
  return row?.n ?? 0
}
