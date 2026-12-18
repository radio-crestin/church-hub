import { getRecording } from '../getRecording'
import { upsertRecordingNote } from '../upsertRecordingNote'

/** The open pause's note (by "auto", no length yet) gets how long the recording was paused there. */
export function closePauseNote(recordingId: string, pausedForMs: number): void {
  const open = getRecording(recordingId)
    .notes.filter((n) => n.by === 'auto' && n.pausedForMs === null)
    .at(-1)
  if (open)
    upsertRecordingNote({ ...open, pausedForMs: Math.round(pausedForMs) })
}
