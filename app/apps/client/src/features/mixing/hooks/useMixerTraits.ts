import { useMixingConsole } from './useMixingConsole'
import type { MixerTraits } from '../types'

/** What the chosen mixer has (its effects, its own scenes, Host FX…); null with none chosen, or while it isn't known. */
export function useMixerTraits(): MixerTraits | null {
  return useMixingConsole().status?.traits ?? null
}
