import { forgetOwnCopies } from '~/features/phone-join/service/ownCopies'
import {
  forgetChurchBinding,
  listChurchBindings,
} from '~/features/public-app/service/churchBinding'
import type { PhoneAccount } from '../types'

const churchIdOf = (account: PhoneAccount) => account.joined?.church?.churchId

/**
 * The church of an account signed out of, forgotten when none of the
 * `others` opens it: its copy on this phone goes at the next start
 * (forgetLeftChurches).
 */
export function forgetChurchOf(
  account: PhoneAccount,
  others: PhoneAccount[],
): void {
  const churchId = churchIdOf(account)
  if (!churchId || others.some((other) => churchIdOf(other) === churchId)) {
    return
  }
  forgetOwnCopies(churchId)
  // Already forgotten when the church removed the phone (leaveRemovedChurch).
  if (listChurchBindings().some((kept) => kept.churchId === churchId)) {
    forgetChurchBinding(churchId)
  }
}
