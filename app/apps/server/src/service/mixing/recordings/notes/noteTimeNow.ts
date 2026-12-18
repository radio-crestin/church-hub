import { getPlayback } from '../playback/currentPlayback'
import { recordingPositionAt } from '../recorder/activeRecordings'
import type { Recording } from '../types'

/** Where a note goes when no time is given: now while it records, the playback position while it plays; else null. */
export function noteTimeNow(recording: Recording): number | null {
  if (recording.status === 'recording') {
    return recordingPositionAt(recording.id, Date.now()) ?? recording.durationMs
  }
  const playing = getPlayback()
  if (
    playing &&
    playing.status !== 'stopped' &&
    playing.recordingId === recording.id
  ) {
    return playing.positionMs
  }
  return null
}
