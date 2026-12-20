import type { PhoneAccount } from '../types'

/** The computer's host, for an account whose church isn't named. */
const hostOf = (apiUrl: string) => {
  try {
    return new URL(apiUrl).host
  } catch {
    return apiUrl
  }
}

/**
 * What the chooser says of an account: who it signs in as (else where),
 * and the church (else the computer's address) when that isn't the title.
 */
export function accountLabels(account: PhoneAccount) {
  const place = account.joined?.churchName ?? hostOf(account.apiUrl)
  return account.userName
    ? { title: account.userName, place }
    : { title: place, place: null }
}
