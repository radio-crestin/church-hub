import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingRecordingNotes as notes } from '../../../db/schema/mixing-recordings'

/** Deletes one note of a recording; true when there was one. */
export function deleteRecordingNoteRow(
  recordingId: string,
  noteId: string,
): boolean {
  const deleted = getDatabase()
    .delete(notes)
    .where(and(eq(notes.recordingId, recordingId), eq(notes.id, noteId)))
    .returning({ id: notes.id })
    .all()
  return deleted.length > 0
}
