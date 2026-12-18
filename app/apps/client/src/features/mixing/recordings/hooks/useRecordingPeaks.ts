import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'

/**
 * Each track's waveform as `bins` peaks (0..1), by track number. Kept apart
 * from the `recordings` area, so a rename or a note doesn't read every
 * track's audio again.
 */
export function useRecordingPeaks(
  recordingId: string,
  bins: number,
  finished: boolean,
) {
  return useQuery({
    queryKey: ['mixing', 'recordingPeaks', recordingId, bins],
    queryFn: () =>
      callMixingTool<Record<string, number[]>>('recording_peaks', {
        recordingId,
        bins,
      }),
    enabled: finished && bins > 0,
    staleTime: Number.POSITIVE_INFINITY,
  })
}
