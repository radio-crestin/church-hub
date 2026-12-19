import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { Band } from '../types'

/** Every band, by name, with its songs and members. */
export function useBands() {
  return useMixingTool<Band[]>('performers', 'band_list')
}
