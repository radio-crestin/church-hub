import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MeasurementResults } from '../acoustics/types'

/** An analysed measurement's curves, modes, RT60, alignment and applied corrections (measure_get_results). */
export function useMeasurementResults(
  roomId: string,
  measurementId: string | null,
) {
  return useMixingTool<MeasurementResults>(
    'rooms',
    'measure_get_results',
    { roomId, measurementId },
    measurementId !== null,
  )
}
