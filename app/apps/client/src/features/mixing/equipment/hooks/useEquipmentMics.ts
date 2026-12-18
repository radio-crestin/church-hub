import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { EquipmentMic } from '../types'

/** Every mic: the built-in models, their saved copies and the ones people added. */
export function useEquipmentMics() {
  return useMixingTool<EquipmentMic[]>('equipment', 'equipment_mic_library')
}
