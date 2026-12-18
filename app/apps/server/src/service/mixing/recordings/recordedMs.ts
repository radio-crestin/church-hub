import type { Recording } from './types'

/** Time recorded so far (pauses left out) while recording, else the recording's length. */
export function recordedMs(recording: Recording, now = Date.now()): number {
  if (recording.status !== 'recording') return recording.durationMs
  if (!recording.startedAt) return 0
  const until = recording.pausedAt ? Date.parse(recording.pausedAt) : now
  return Math.max(
    0,
    until - Date.parse(recording.startedAt) - recording.pausedMs,
  )
}
