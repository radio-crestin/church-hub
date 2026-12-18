import type { RecordingNote } from './types'
import { getDatabase } from '../../../db'
import { mixingRecordingNotes } from '../../../db/schema/mixing-recordings'

/** Saves a note on a recording, new or changed. */
export function upsertRecordingNote(note: RecordingNote): void {
  const values = {
    recordingId: note.recordingId,
    text: note.text,
    track: note.track,
    atMs: note.atMs === null ? null : Math.round(note.atMs),
    by: note.by,
    agentName: note.agent,
    pausedForMs:
      note.pausedForMs === null ? null : Math.round(note.pausedForMs),
    editedAt: note.editedAt ? new Date(note.editedAt) : null,
  }
  getDatabase()
    .insert(mixingRecordingNotes)
    .values({ ...values, id: note.id, createdAt: new Date(note.createdAt) })
    .onConflictDoUpdate({ target: mixingRecordingNotes.id, set: values })
    .run()
}
