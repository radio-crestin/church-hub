import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { PerformerDetail } from '../types'

/** One performer in full: profile, saved sounds, bands and their mics on the stage. */
export function usePerformer(performerId: string | null) {
  return useMixingTool<PerformerDetail>(
    'performers',
    'performer_get',
    { performerId, noteLimit: 1 },
    performerId !== null,
  )
}
