import { getTimeline } from './getTimeline'
import { runningTimelines } from './runningTimelines'
import { upsertTimelineRow } from './upsertTimelineRow'
import { saveInBackground } from '../../../../db/writeTurns'

/**
 * Stops a recording's mixer timeline: writes the changes still waiting, and names Church Hub's own from the change
 * log for good (the log is pruned in time). Nothing when none runs.
 */
export async function endTimeline(recordingId: string): Promise<void> {
  const capture = runningTimelines.get(recordingId)
  if (!capture) return
  runningTimelines.delete(recordingId)
  capture.end()
  // After the changes that still waited to be saved.
  await saveInBackground(() => {
    if (capture.ownRows.size === 0) return
    for (const { id, t, ...change } of getTimeline(recordingId).changes) {
      if (!capture.ownRows.has(id) || change.source === 'church-hub') continue
      upsertTimelineRow(recordingId, t, { kind: 'change', data: change }, id)
    }
  })
}
