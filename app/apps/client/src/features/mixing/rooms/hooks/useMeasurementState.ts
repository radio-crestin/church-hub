import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MeasurementState } from '../measure/types'

/** The chosen console's measurement now, read with a capture setup (capture_get_setup); kept fresh by the `rooms` ping. */
export function useMeasurementState(setupId: string | undefined) {
  const read = useMixingTool<{ measurement: MeasurementState }>(
    'rooms',
    'capture_get_setup',
    { setupId },
    setupId !== undefined,
  )
  return read.data?.measurement
}
