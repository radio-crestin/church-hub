import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { Stage } from '../types'

/** The main room's stage; read again when it or the performers change. */
export function useStage() {
  return useMixingTool<Stage>('stage', 'stage_get')
}
