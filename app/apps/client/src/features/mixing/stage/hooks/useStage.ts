import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { Stage } from '../types'

/** A room's stage (the active console's room when none is given); read again when it or the performers change. */
export function useStage(roomId?: string) {
  return useMixingTool<Stage>(
    'stage',
    'stage_get',
    roomId === undefined ? {} : { roomId },
  )
}
