import type { JoinedDevice } from '~/features/phone-join/service/joinedDevice'
import type { StoredComputer } from '~/service/api-url'

/** The computer the phone connects to now, as an account. */
export interface LivePhoneAccount extends StoredComputer {
  /** The invite's device it signs in with, when it joined by one. */
  joined: JoinedDevice | null
}

/**
 * An account the phone signed into (features/phone-accounts), kept until
 * the user signs out of it: switching back to it needs no new sign-in.
 */
export interface PhoneAccount extends LivePhoneAccount {
  id: string
  /** Who it signs in as, once the computer said. */
  userName?: string
  /** Unix ms it was last opened: the chooser lists the latest first. */
  usedAt: number
}
