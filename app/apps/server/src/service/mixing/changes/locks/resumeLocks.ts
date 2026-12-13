import { inArray } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingLocks } from '../../../../db/schema'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * Gives these parameters (all, for 'all') back to automation; returns the
 * keys that were locked.
 */
export function resumeLocks(keys: string[] | 'all'): string[] {
  const resumed = getDatabase()
    .delete(mixingLocks)
    .where(keys === 'all' ? undefined : inArray(mixingLocks.paramKey, keys))
    .returning({ key: mixingLocks.paramKey })
    .all()
    .map((row) => row.key)
  if (resumed.length > 0) {
    mixingLogger.info('Resumed', { keys: resumed })
    emitMixingEvent({ type: 'locks' })
  }
  return resumed
}
