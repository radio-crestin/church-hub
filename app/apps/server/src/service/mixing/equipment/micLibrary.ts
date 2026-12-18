import { listProfiles } from './listProfiles'
import type { MicProfile } from './types'

/** Every mic to pick from: the built-in models (or their saved copies) and the ones people added. */
export function micLibrary(purpose?: MicProfile['purpose']): MicProfile[] {
  return (listProfiles('mic') as MicProfile[]).filter(
    (mic) => !purpose || (mic.purpose ?? 'measurement') === purpose,
  )
}
