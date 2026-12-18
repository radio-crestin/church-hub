import { startingRecordings } from './startingRecordings'
import { MixingConflictError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'
import { listRecordings } from '../listRecordings'

/** The recording given, or the one recording (or starting) now. */
export function runningRecordingId(recordingId?: string): string {
  if (recordingId) {
    return startingRecordings.has(recordingId)
      ? recordingId
      : getRecording(recordingId).id
  }
  const running = listRecordings().find((r) => r.status === 'recording')
  const id = running?.id ?? startingRecordings.keys().next().value
  if (!id) throw new MixingConflictError('Nothing is recording.')
  return id
}
