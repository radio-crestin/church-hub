import type { NoteAuthor, RecordingNote } from './types'
import type { mixingRecordingNotes } from '../../../db/schema/mixing-recordings'

export function toRecordingNote(
  row: typeof mixingRecordingNotes.$inferSelect,
): RecordingNote {
  return {
    id: row.id,
    recordingId: row.recordingId,
    text: row.text,
    track: row.track,
    atMs: row.atMs,
    by: row.by as NoteAuthor,
    agent: row.agentName,
    pausedForMs: row.pausedForMs,
    marker: null,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
  }
}
