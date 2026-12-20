import { startAppOn } from '~/features/app-links/service/startAppOn'
import { keepJoinedDevice } from '~/features/phone-join/service/joinedDevice'
import { storeComputer } from '~/service/api-url'
import { currentPhoneAccount } from './currentPhoneAccount'
import { rememberPhoneAccount } from './rememberPhoneAccount'
import type { PhoneAccount } from '../types'

/**
 * Opens a remembered account: the app starts anew on its computer, signed
 * in with its kept token (no new sign-in while it stands). The one it
 * leaves stays remembered, its chat keys too (they are kept per church).
 */
export function switchPhoneAccount(account: PhoneAccount): void {
  if (!currentPhoneAccount()) rememberPhoneAccount()
  storeComputer(account)
  if (account.joined) keepJoinedDevice(account.joined)
  startAppOn('/')
}
