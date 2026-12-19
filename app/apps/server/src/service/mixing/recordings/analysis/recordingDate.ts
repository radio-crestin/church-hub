import type { Recording } from '../types'

/** A recording's date: "2026-10-18". */
export function recordingDate(
  recording: Pick<Recording, 'startedAt' | 'createdAt'>,
): string {
  return (recording.startedAt ?? recording.createdAt).slice(0, 10)
}
