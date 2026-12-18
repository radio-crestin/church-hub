import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MicReport, PolarPattern } from '../types'

/** A mic's response curve, starting EQ and pattern, in one of its patterns. */
export function useMicReport(id: string, pattern?: PolarPattern) {
  return useMixingTool<MicReport>('equipment', 'equipment_mic_response', {
    id,
    ...(pattern && { pattern }),
  })
}
