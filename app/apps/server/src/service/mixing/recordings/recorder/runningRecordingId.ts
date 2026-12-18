import { MixingConflictError } from '../../console/mixingErrors'
import { getRecording } from '../getRecording'
import { listRecordings } from '../listRecordings'

/** The recording given, or the one recording now. */
export function runningRecordingId(recordingId?: string): string {
  if (recordingId) return getRecording(recordingId).id
  const running = listRecordings().find((r) => r.status === 'recording')
  if (!running) throw new MixingConflictError('Nothing is recording.')
  return running.id
}
