import { inArray } from 'drizzle-orm'

import type { RecordingNote } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'

/** The markers put in Changes while the given recordings ran, as notes at their moments. */
export function listRecordingMarkers(recordingIds: string[]): RecordingNote[] {
  return getDatabase()
    .select()
    .from(mixingLocators)
    .where(inArray(mixingLocators.recordingId, recordingIds))
    .all()
    .map((row) => ({
      id: `marker-${row.id}`,
      recordingId: row.recordingId as string,
      text: row.note,
      track: null,
      atMs: row.recordingAtMs,
      by: 'user',
      agent: null,
      pausedForMs: null,
      marker: { id: row.id, name: row.name },
      createdAt: row.createdAt.toISOString(),
      editedAt: null,
    }))
}
