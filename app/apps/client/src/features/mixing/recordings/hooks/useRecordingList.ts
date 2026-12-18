import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { RecordingListResult } from '../types'

/** The recordings, what plays now, routing to put back and the free disk space; fresh with each `recordings` ping. */
export function useRecordingList() {
  return useMixingTool<RecordingListResult>('recordings', 'recording_list')
}
