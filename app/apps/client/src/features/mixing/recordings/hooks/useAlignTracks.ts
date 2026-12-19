import { useMutation } from '@tanstack/react-query'

import { useRecordingAction } from './useRecordingAction'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { AlignResult } from '../types'

interface AlignInput {
  recordingId: string
  trackA: number
  trackB: number
  fromMs: number
  toMs: number
}

/** Long enough for a long loop read in the worker. */
const MEASURE_TIMEOUT_MS = 60_000

/** align_tracks: measure two tracks (reads only), then apply the plan with the person's agreement. */
export function useAlignTracks() {
  const measure = useMutation({
    mutationFn: (input: AlignInput) =>
      callMixingTool<AlignResult>('align_tracks', input, MEASURE_TIMEOUT_MS),
  })
  const apply = useRecordingAction<
    AlignInput & { apply: true; userAgreed: true },
    AlignResult
  >('align_tracks')
  return { measure, apply }
}
