import { findProfile } from './findProfile'
import { micPatterns } from './micPatterns'
import type { MicLookup } from './types'

/**
 * A mic of the library or the saved profiles by its id, name or an alias
 * ("sm58", "beta 58"), as the stage and the line check need it; null when
 * there is none. The one mic lookup outside this folder.
 */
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
    ...(mic.diaphragm && { diaphragm: mic.diaphragm }),
    ...(mic.sensitivityDbvPerPa !== undefined && {
      sensitivityDbvPerPa: mic.sensitivityDbvPerPa,
    }),
    ...(mic.switches?.length && { switches: mic.switches }),
    builtIn: Boolean(mic.builtIn),
  }
}
