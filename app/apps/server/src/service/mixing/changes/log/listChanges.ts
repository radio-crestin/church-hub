import { desc } from 'drizzle-orm'

import { type ChangeFilter, pageCondition } from './changeFilter'
import { withUndone } from './withUndone'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { writesSetup } from '../../console/writesSetup'
import { shortMixerChange } from '../../mixers/changes/shortMixerChange'
import type { MixChange } from '../types'

export interface ChangePage {
  changes: MixChange[]
  /** Pass as `before` for the next (older) page; null on the last. */
  nextBefore: number | null
}

export interface ChangeQuery extends ChangeFilter {
  limit: number
  /** Changes older than this id (the next page). */
  before?: number
}

const listed = (change: MixChange): MixChange => ({
  ...shortMixerChange(change),
  ...(writesSetup([change.change]) && { needsSetup: true }),
})

/**
 * The log, newest first: `limit` changes older than the id `before`, by
 * source, strip, time or group. AI Mixing: osc_list_changes.
 */
export function listChanges(query: ChangeQuery): ChangePage {
  const rows = getDatabase()
    .select()
    .from(mixingChanges)
    .where(pageCondition(query, query.before))
    .orderBy(desc(mixingChanges.id))
    .limit(query.limit + 1)
    .all()
  const page = rows.slice(0, query.limit)
  return {
    changes: withUndone(page).map(listed),
    nextBefore: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
  }
}
