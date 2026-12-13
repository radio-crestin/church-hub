import { asc } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingLocks } from '../../../../db/schema'
import type { MixTarget, MixValue } from '../../types'
import type { MixLock } from '../types'

/** The parameters the operator holds, oldest first. */
export function listLocks(): MixLock[] {
  return getDatabase()
    .select()
    .from(mixingLocks)
    .orderBy(asc(mixingLocks.lockedAt))
    .all()
    .map((row) => ({
      key: row.paramKey,
      target: JSON.parse(row.target) as MixTarget,
      param: row.param as MixValue['param'],
      lockedAt: row.lockedAt.getTime(),
    }))
}
