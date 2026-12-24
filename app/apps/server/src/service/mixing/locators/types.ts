/** A moment in the service marked in the Changes view ("Sermon", "Worship"). */
export interface MixLocator {
  id: number
  name: string
  /** The moment it marks (Unix ms). */
  at: number
  /** What happened there, for people and agents; '' when nothing was written. */
  note: string
  /** The recording that ran when it was put, whose notes show it too; else null. */
  recordingId: string | null
  /** Where in that recording (ms, pauses left out). */
  recordingAtMs: number | null
}
