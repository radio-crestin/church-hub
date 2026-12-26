import { forgetComputer } from '~/service/api-url'
import { forgetChurchOf } from './forgetChurchOf'
import { isSameAccount } from './isSameAccount'
import { livePhoneAccount } from './livePhoneAccount'
import { keepPhoneAccounts, listPhoneAccounts } from './phoneAccountStore'
import type { PhoneAccount } from '../types'

/**
 * Signs the phone out of one account: it forgets it, and the computer
 * too when it is the one the phone connects to now (true then: the caller
 * starts over), and its church's copy on this phone unless another account
 * opens it. The other accounts stay as they are.
 */
export function signOutPhoneAccount(account: PhoneAccount): boolean {
  const others = listPhoneAccounts().filter(({ id }) => id !== account.id)
  keepPhoneAccounts(others)
  forgetChurchOf(account, others)
  const live = livePhoneAccount()
  if (!live || !isSameAccount(live, account)) return false
  forgetComputer()
  return true
}
