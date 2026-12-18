/** A recording the audio process runs now: its clock, its routing, and its input levels (dBFS per track). */
export interface ActiveRecording {
  id: string
  consoleKey: string
  sampleRate: number
  /** When audio started (epoch ms). */
  startedAt: number
  pausedMs: number
  pausedAt: number | null
  levels: number[]
  frames: number
}

/** The recordings running in this server, by id. */
export const activeRecordings = new Map<string, ActiveRecording>()

/** Ms into a running recording at `epochMs` (pauses left out); null while paused or when not running. */
export function recordingPositionAt(
  id: string,
  epochMs: number,
): number | null {
  const active = activeRecordings.get(id)
  if (!active || active.pausedAt !== null) return null
  return Math.max(0, epochMs - active.startedAt - active.pausedMs)
}
