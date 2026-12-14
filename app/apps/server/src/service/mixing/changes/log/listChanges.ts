import { desc, lt } from 'drizzle-orm'

import { withUndone } from './withUndone'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { MixChange } from '../types'

export interface ChangePage {
  changes: MixChange[]
  /** Pass as `before` for the next (older) page; null on the last. */
  nextBefore: number | null
}

/** The log, newest first: `limit` changes older than the id `before`. */
export function listChanges(limit: number, before?: number): ChangePage {
  const rows = getDatabase()
    .select()
    .from(mixingChanges)
    .where(before === undefined ? undefined : lt(mixingChanges.id, before))
    .orderBy(desc(mixingChanges.id))
    .limit(limit + 1)
    .all()
  const page = rows.slice(0, limit)
  return {
    changes: withUndone(page),
    nextBefore: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  }
}
