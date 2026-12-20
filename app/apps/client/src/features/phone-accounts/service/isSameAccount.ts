import type { LivePhoneAccount } from '../types'

/**
 * Whether two are the same account: on the same computer, with the same
 * credential (an invite's device token, which stays; else the account's
 * own token from the computer's code).
 */
export function isSameAccount(a: LivePhoneAccount, b: LivePhoneAccount) {
  return (
    a.apiUrl === b.apiUrl &&
    (a.joined?.token ?? a.token) === (b.joined?.token ?? b.token)
  )
}
