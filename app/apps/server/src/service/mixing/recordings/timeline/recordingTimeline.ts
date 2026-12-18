import { getTimeline } from './getTimeline'
import { summarizeChanges } from './summarizeChanges'
import { getRecording } from '../getRecording'

/** A recording's mixer timeline as data: every change at its time, and the summary per parameter. */
export function recordingTimeline(recordingId: string) {
  getRecording(recordingId)
  const { state, changes } = getTimeline(recordingId)
  if (!state) {
    return { recordingId, captured: false as const, changes: [], summary: null }
  }
  return {
    recordingId,
    captured: true as const,
    startedAt: state.takenAt,
    changes: changes.map(({ id: _, ...change }) => change),
    summary: summarizeChanges(changes),
  }
}
