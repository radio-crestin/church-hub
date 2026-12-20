import { forgetComputer } from '~/service/api-url'
import { isSameAccount } from './isSameAccount'
import { livePhoneAccount } from './livePhoneAccount'
import { keepPhoneAccounts, listPhoneAccounts } from './phoneAccountStore'
import type { PhoneAccount } from '../types'

/**
 * Signs the phone out of one account: it forgets it, and the computer
 * too when it is the one the phone connects to now (true then: the caller
 * starts over). The other accounts stay as they are.
 */
export function signOutPhoneAccount(account: PhoneAccount): boolean {
  keepPhoneAccounts(listPhoneAccounts().filter(({ id }) => id !== account.id))
  const live = livePhoneAccount()
  if (!live || !isSameAccount(live, account)) return false
  forgetComputer()
  return true
}
