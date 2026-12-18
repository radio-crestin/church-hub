import { asc, eq } from 'drizzle-orm'

import { attributeChanges } from './attributeChanges'
import type { StoredChange, StoredTimeline, TimelineState } from './types'
import { getDatabase } from '../../../../db'
import { mixingRecordingTimeline as rows } from '../../../../db/schema/mixing-recordings'

/**
 * A recording's mixer timeline: the state at its start (null when it was recorded without one: an import, or the
 * console couldn't be read) and every change in time order, Church Hub's own named from the change log.
 */
export function getTimeline(recordingId: string): StoredTimeline {
  const all = getDatabase()
    .select()
    .from(rows)
    .where(eq(rows.recordingId, recordingId))
    .orderBy(asc(rows.atMs), asc(rows.id))
    .all()
  const state = all.find((row) => row.kind === 'state')
  const changes = all
    .filter((row) => row.kind === 'change')
    .map((row) => ({ ...(row.data as StoredChange), t: row.atMs, id: row.id }))
  return {
    state: state ? (state.data as TimelineState) : null,
    changes: attributeChanges(changes),
  }
}
