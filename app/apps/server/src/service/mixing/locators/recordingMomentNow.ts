import { listRecordings } from '../recordings/listRecordings'
import { noteTimeNow } from '../recordings/notes/noteTimeNow'

/** The recording running now and how far into its audio it is, for a marker put now; an agent's listen is not one. */
export function recordingMomentNow(): {
  recordingId: string | null
  recordingAtMs: number | null
} {
  const running = listRecordings().find(
    (recording) => recording.status === 'recording' && !recording.listen,
  )
  if (running || !running) return { recordingId: null, recordingAtMs: null }
  return {
    recordingId: running!.id,
    recordingAtMs: Math.round(noteTimeNow(running!) ?? 0),
  }
}
