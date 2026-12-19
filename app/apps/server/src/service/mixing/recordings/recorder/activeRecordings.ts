/** A recording the audio process runs now: its clock, its routing, and its input levels (dBFS per track). */
export interface ActiveRecording {
  id: string
  consoleKey: string
  sampleRate: number
  pausedMs: number
  pausedAt: number | null
  levels: number[]
  /** Frames in the tracks (pauses left out), as the audio process last counted them. */
  frames: number
  /** When `frames` was counted (epoch ms). */
  framesAt: number
  /** Frames the audio process lost so far (it fell behind): the tracks skip there. */
  droppedFrames: number
}

/** How far the clock runs on past the last count: a little over the 100 ms between the audio process's counts. */
const AHEAD_MS = 250

/** The recordings running in this server, by id. */
export const activeRecordings = new Map<string, ActiveRecording>()

/** The audio process counted `frames` in the tracks at `epochMs`. */
export function countFrames(
  active: ActiveRecording,
  frames: number,
  epochMs: number,
): void {
  active.frames = frames
  active.framesAt = epochMs
}

/**
 * Ms into a running recording's audio at `epochMs`: its last frame count, plus the time since (at most `AHEAD_MS`),
 * so a note and a mixer change at the same moment of the audio get the same time. Null while paused or not running.
 */
export function recordingPositionAt(
  id: string,
  epochMs: number,
): number | null {
  const active = activeRecordings.get(id)
  if (!active || active.pausedAt !== null) return null
  const since = Math.min(Math.max(0, epochMs - active.framesAt), AHEAD_MS)
  return (active.frames / active.sampleRate) * 1000 + since
}
