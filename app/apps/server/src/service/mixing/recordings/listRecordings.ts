import { desc, eq } from 'drizzle-orm'

import { listRecordingNotes } from './listRecordingNotes'
import { toRecording } from './toRecording'
import type { Recording } from './types'
import { getDatabase } from '../../../db'
import { mixingRecordings } from '../../../db/schema/mixing-recordings'

/** Every recording, newest first, or the one with `id`; with their notes. */
export function listRecordings(id?: string): Recording[] {
  const rows = getDatabase()
    .select()
    .from(mixingRecordings)
    .where(id === undefined ? undefined : eq(mixingRecordings.id, id))
    .orderBy(desc(mixingRecordings.createdAt))
    .all()
  const notes = listRecordingNotes(rows.map((row) => row.id))
  return rows.map((row) => toRecording(row, notes.get(row.id) ?? []))
}
