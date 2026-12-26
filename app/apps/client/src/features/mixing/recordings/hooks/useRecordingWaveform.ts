import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import { RECORDING_WAVEFORM_QUERY_KEY } from '../../constants'
import type { RecordingWaveform } from '../types'

/** A `waveform` ping says when more is read; asked again this often too, for one sent before this page listened. */
const LOOK_AGAIN_MS = 2000

/**
 * A finished recording's waveform, as far as the server has read it: a long
 * service's tracks come one after another over minutes. Once whole it isn't
 * asked for again, whatever the width, and it is kept apart from the
 * `recordings` area, so a rename or a note doesn't read it again either.
 */
export function useRecordingWaveform(recordingId: string, finished: boolean) {
  return useQuery({
    queryKey: [...RECORDING_WAVEFORM_QUERY_KEY, recordingId],
    queryFn: () =>
      callMixingTool<RecordingWaveform>('recording_waveform', { recordingId }),
    enabled: finished,
    staleTime: ({ state: { data } }) =>
      data &&
      !data.reading &&
      !data.error &&
      Object.values(data.tracks).every((peaks) => peaks.length > 0)
        ? Number.POSITIVE_INFINITY
        : 0,
    refetchInterval: ({ state }) =>
      state.data?.reading ? LOOK_AGAIN_MS : false,
  })
}
