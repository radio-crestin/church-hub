import { soloedIn } from './soloedIn'
import type { ListenSession, ListenStatus } from './types'

/** A listen as the app and agents see it. */
export function listenStatusOf(listen: ListenSession): ListenStatus {
  return {
    strip: listen.strip,
    label: listen.label,
    mode: listen.mode,
    since: listen.since,
    by: listen.by,
    clearedSolos: soloedIn(listen.saved, listen.session.address.kind),
  }
}
