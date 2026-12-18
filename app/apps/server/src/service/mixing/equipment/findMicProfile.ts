import { findProfile } from './findProfile'
import { micPatterns } from './micPatterns'
import type { MicLookup } from './types'

/** A mic of the library or the saved profiles by id or name, as the stage needs it; null when there is none. */
export function findMicProfile(id: string): MicLookup | null {
  const mic = findProfile(id, 'mic')
  if (mic?.kind !== 'mic') return null
  const [pattern] = micPatterns(mic)
  return {
    id: mic.id,
    name: mic.name,
    model: mic.model ?? mic.name,
    ...(mic.micType && { micType: mic.micType }),
    ...(pattern && { pattern }),
    ...(mic.phantomPower && { phantom: mic.phantomPower.required }),
    builtIn: Boolean(mic.builtIn),
  }
}
