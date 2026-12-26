import { upsertLocator } from '../../locators/upsertLocator'
import { emitMixingEvent } from '../../mixingEvents'
import { deleteRecordingNoteRow } from '../deleteRecordingNoteRow'
import { getRecording } from '../getRecording'

/** Deletes a note, or takes a marker out of the recording; true when there was one. */
export function deleteRecordingNote(
  recordingId: string,
  noteId: string,
): boolean {
  const marker = getRecording(recordingId).notes.find(
    (note) => note.id === noteId,
  )?.marker
  if (marker) {
    // Out of the recording only: the marker stays in Changes.
    upsertLocator({ id: marker.id, recordingId: null, recordingAtMs: null })
    emitMixingEvent({ type: 'recordings' })
    return true
  }
  const deleted = deleteRecordingNoteRow(recordingId, noteId)
  if (deleted) emitMixingEvent({ type: 'recordings' })
  return deleted
}
