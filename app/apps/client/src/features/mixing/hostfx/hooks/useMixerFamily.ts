import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { MixerFamily } from '../types'

/** The console family Host FX plans for: an X Air, or an X32 (the practice mixer is one). */
export function useMixerFamily(): MixerFamily {
  const { status } = useMixingConsole()
  return status?.console?.kind === 'xair' ? 'xair' : 'x32'
}
