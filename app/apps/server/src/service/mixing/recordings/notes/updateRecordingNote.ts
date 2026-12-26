import { checkNoteTrack } from './checkNoteTrack'
import { cleanNoteText } from './cleanNoteText'
import { updateMarkerNote } from './updateMarkerNote'
import { MixingInputError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { getRecording } from '../getRecording'
import type { NoteAuthor, RecordingNote } from '../types'
import { upsertRecordingNote } from '../upsertRecordingNote'

/** Changes a note's text, its track (null: all tracks) or its moment (null: the whole take). */
export function updateRecordingNote(
  recordingId: string,
  noteId: string,
  change: {
    text?: string
    track?: number | null
    atMs?: number | null
    by?: NoteAuthor
  },
): RecordingNote {
  const recording = getRecording(recordingId)
  const note = recording.notes.find((n) => n.id === noteId)
  if (!note) {
    throw new MixingInputError(`"${recording.name}" has no note ${noteId}.`)
  }
  if (note.marker) {
    const text =
      change.text === undefined ? undefined : cleanNoteText(change.text, true)
    return updateMarkerNote(note, note.marker, { ...change, text })
  }
  if (change.track !== undefined) checkNoteTrack(recording, change.track)
  const updated: RecordingNote = {
    ...note,
    ...(change.text !== undefined && { text: cleanNoteText(change.text) }),
    ...(change.track !== undefined && { track: change.track }),
    ...(change.atMs !== undefined && { atMs: change.atMs }),
    // A person's words on a pause note make it theirs.
    ...(change.by && change.text !== undefined && { by: change.by }),
    editedAt: new Date().toISOString(),
  }
  upsertRecordingNote(updated)
  emitMixingEvent({ type: 'recordings' })
  return updated
}
