import { WEB_APP_API_ORIGIN } from '~/config'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'

/** The invite the phone joined its church with. */
export interface JoinedDevice {
  /** The invite's device token: the phone signs in with it. */
  token: string
  /** Absent: the church wasn't named yet. */
  churchName?: string
  /**
   * The church as Church Hub Cloud keeps it, so the phone runs it by itself
   * with the computer off. Absent on a phone that joined before it could,
   * until it next reaches the computer (keepPhoneChurch).
   */
  church?: ChurchBinding
}

const STORAGE_KEY = 'church-hub-joined-device'

/**
 * The invite's device the phone signs in with at every start, as the web
 * app does: only while it is connected by the invite (its computer's
 * address is then the tunnel's own); a phone paired by the computer's
 * code since has its own account's token instead.
 */
export function joinedDevice(apiUrl: string | null): JoinedDevice | null {
  if (apiUrl !== WEB_APP_API_ORIGIN) return null
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(stored) as JoinedDevice) : null
  } catch {
    return null
  }
}

export function keepJoinedDevice(device: JoinedDevice): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(device))
}

export function forgetJoinedDevice(): void {
  localStorage.removeItem(STORAGE_KEY)
}
