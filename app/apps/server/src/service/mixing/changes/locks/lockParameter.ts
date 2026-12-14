import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingLocks } from '../../../../db/schema'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import type { MixTarget, MixValue } from '../../types'
import { mixValueKey } from '../mixValueKey'

/**
 * The operator moved this parameter: automation and the assistant leave it
 * alone until it is resumed ("Manual until resumed"). Pings `locks` only when
 * it wasn't locked already.
 */
export function lockParameter(
  target: MixTarget,
  param: MixValue['param'],
): void {
  const key = mixValueKey(target, param)
  const db = getDatabase()
  const locked = db
    .select({ key: mixingLocks.paramKey })
    .from(mixingLocks)
    .where(eq(mixingLocks.paramKey, key))
    .get()
  if (locked) return
  db.insert(mixingLocks)
    .values({
      paramKey: key,
      target: JSON.stringify(target),
      param,
      lockedAt: new Date(),
    })
    .onConflictDoNothing()
    .run()
  mixingLogger.info('Manual until resumed', { key })
  emitMixingEvent({ type: 'locks' })
}
