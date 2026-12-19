import { useMixingTool } from '../../agents/hooks/useMixingTool'
import type { LibraryMic } from '../types'

/** The stage mics to pick a model from: the built-in library and the user's profiles. */
export function useMicLibrary() {
  return useMixingTool<LibraryMic[]>('equipment', 'equipment_mic_library', {
    purpose: 'stage',
  })
}
