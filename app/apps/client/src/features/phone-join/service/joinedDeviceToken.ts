import { WEB_APP_API_ORIGIN } from '~/config'

/** The device token of the invite the phone joined its church with. */
const STORAGE_KEY = 'church-hub-joined-device-token'

/**
 * The device token the phone signs in with at every start, as the web app
 * does: only while it is connected by the invite (its computer's address
 * is then the tunnel's own); a phone paired by the computer's code since
 * has its own account's token instead.
 */
export function joinedDeviceToken(apiUrl: string): string | null {
  if (apiUrl !== WEB_APP_API_ORIGIN) return null
  return localStorage.getItem(STORAGE_KEY)
}

export function keepJoinedDeviceToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token)
}
