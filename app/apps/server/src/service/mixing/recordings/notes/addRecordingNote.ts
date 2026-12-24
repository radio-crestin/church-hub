import { checkNoteTrack } from './checkNoteTrack'
import { cleanNoteText } from './cleanNoteText'
import { noteTimeNow } from './noteTimeNow'
import type { ToolCaller } from '../../mcp/types'
import { emitMixingEvent } from '../../mixingEvents'
import { getRecording } from '../getRecording'
import type { NoteAuthor, RecordingNote } from '../types'
import { upsertRecordingNote } from '../upsertRecordingNote'

/**
 * A note on a recording, about one track or all, at a moment or the whole take. Without `atMs` it goes at the moment
 * recording or playing now, else about the whole take; `null` is the whole take.
 */
export function addRecordingNote(
  recordingId: string,
  input: { text: string; track?: number; atMs?: number | null; by: NoteAuthor },
  caller: ToolCaller,
): RecordingNote {
  const recording = getRecording(recordingId)
  const track = input.track ?? null
  checkNoteTrack(recording, track)
  const note: RecordingNote = {
    id: crypto.randomUUID(),
    recordingId,
    text: cleanNoteText(input.text),
    track,
    atMs: input.atMs === undefined ? noteTimeNow(recording) : input.atMs,
    by: input.by,
    agent: caller.kind === 'agent' ? caller.agent : null,
    pausedForMs: null,
    marker: null,
    createdAt: new Date().toISOString(),
    editedAt: null,
  }
  upsertRecordingNote(note)
  emitMixingEvent({ type: 'recordings' })
  return note
}
