import { emitMixingEvent } from '../../mixingEvents'
import { deleteRecordingNoteRow } from '../deleteRecordingNoteRow'
import { getRecording } from '../getRecording'

/** Deletes a note; true when there was one. */
export function deleteRecordingNote(
  recordingId: string,
  noteId: string,
): boolean {
  getRecording(recordingId)
  const deleted = deleteRecordingNoteRow(recordingId, noteId)
  if (deleted) emitMixingEvent({ type: 'recordings' })
  return deleted
}
