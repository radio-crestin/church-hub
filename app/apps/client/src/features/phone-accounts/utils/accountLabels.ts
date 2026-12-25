import { churchOfDevice } from '~/features/phone-join/service/churchOfDevice'
import { isTunnelAddress } from '~/service/api-url'
import type { PhoneAccount } from '../types'

/** The computer's host, for an account paired by its code. */
const hostOf = (apiUrl: string) => {
  try {
    return new URL(apiUrl).host
  } catch {
    return apiUrl
  }
}

/** An invite's account is reached by an address of the app's own, never shown. */
const isByInvite = ({ joined, apiUrl }: PhoneAccount) =>
  joined !== null || isTunnelAddress(apiUrl)

/**
 * What the chooser says of an account: who it signs in as (else where),
 * and the church (`unnamed` until it is known; the computer's address for
 * one paired by its code) when that isn't the title.
 */
export function accountLabels(account: PhoneAccount, unnamed: string) {
  const { joined, apiUrl, userName } = account
  const place =
    churchOfDevice(joined)?.churchName ??
    joined?.churchName ??
    (isByInvite(account) ? unnamed : hostOf(apiUrl))
  return userName ? { title: userName, place } : { title: place, place: null }
}
