import { saveChurchBinding } from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { joinChurch } from './joinChurch'
import { memberRequest } from './memberRequest'
import { APP_HOME } from './appHome'

/** What founding a church on the web asks for. */
export interface NewChurch {
  name: string
  city: string
  /** ISO 3166-1 alpha-2. */
  country: string
  /** The founder's name in the church (its super admin user). */
  userName: string
}

/**
 * Founds a church with the signed-in Google account as its owner, and runs
 * Church Hub in this browser as its super admin: the church's server in
 * the browser, synced through the cloud, starting like a new PC. A PC
 * signed in with the same account later recovers it (Settings › Cloud).
 */
export async function foundWebChurch(
  ticket: string,
  church: NewChurch,
): Promise<void> {
  const device = await memberRequest<{ churchId: string; token: string }>(
    ticket,
    '/churches',
    'POST',
    church,
  )
  const binding = await joinChurch({
    serviceUrl: CURRENT_BACKEND_URL,
    churchId: device.churchId,
    token: device.token,
    pcSignalId: null,
    relayUrl: CURRENT_BACKEND_URL,
  })
  saveChurchBinding({ ...binding, founded: true })
  window.location.replace(APP_HOME)
}
