import { currentListen } from './currentListen'
import { soloedIn } from './soloedIn'
import type { ListenStatus } from './types'

/** What is being listened to now, or null. */
export function listenStatus(): ListenStatus | null {
  const now = currentListen()
  if (!now) return null
  return {
    strip: now.strip,
    label: now.label,
    mode: now.mode,
    since: now.since,
    by: now.by,
    clearedSolos: soloedIn(now.saved, now.session.address.kind),
  }
}
