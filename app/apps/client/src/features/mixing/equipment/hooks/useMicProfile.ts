import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { MicProfileDetail } from '../types'

/** A mic's profile: its datasheet sources and a measurement mic's calibration. */
export function useMicProfile(id: string) {
  return useMixingTool<MicProfileDetail>('equipment', 'equipment_get_profile', {
    id,
  })
}
