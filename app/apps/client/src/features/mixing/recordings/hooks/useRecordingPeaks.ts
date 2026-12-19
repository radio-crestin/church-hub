import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'

/** The peaks a waveform is drawn from at any width: the server reads a finished recording's audio once at these. */
const PEAK_BINS = 2000

/**
 * Each track's waveform as PEAK_BINS peaks (0..1), by track number: asked
 * once per finished recording, whatever the width, so a resize never reads
 * the audio again nor blanks the lanes. Kept apart from the `recordings`
 * area, so a rename or a note doesn't read them again either.
 */
export function useRecordingPeaks(recordingId: string, finished: boolean) {
  return useQuery({
    queryKey: ['mixing', 'recordingPeaks', recordingId],
    queryFn: () =>
      callMixingTool<Record<string, number[]>>('recording_peaks', {
        recordingId,
        bins: PEAK_BINS,
      }),
    enabled: finished,
    staleTime: Number.POSITIVE_INFINITY,
  })
}
