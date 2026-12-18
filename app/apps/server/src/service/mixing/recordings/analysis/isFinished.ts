import type { Recording } from '../types'

/** Whether a recording's files no longer change: done, or interrupted (what was written stays). */
export function isFinished(recording: Pick<Recording, 'status'>): boolean {
  return recording.status === 'done' || recording.status === 'interrupted'
}
