import { isSameAccount } from './isSameAccount'
import { livePhoneAccount } from './livePhoneAccount'
import { keepPhoneAccounts, listPhoneAccounts } from './phoneAccountStore'
import type { PhoneAccount } from '../types'

/** The same person on the same computer and room, paired again. */
const isRepaired = (kept: PhoneAccount, account: PhoneAccount) =>
  account.userName !== undefined &&
  kept.userName === account.userName &&
  kept.apiUrl === account.apiUrl &&
  kept.pairing?.room === account.pairing?.room

/**
 * Remembers the account the phone connects to now (at every start, and
 * with its user's name once the computer says it), as the latest opened.
 * A new code of the same person replaces their old one.
 */
export function rememberPhoneAccount(details: { userName?: string } = {}) {
  const live = livePhoneAccount()
  if (!live) return
  const accounts = listPhoneAccounts()
  const kept = accounts.find((account) => isSameAccount(account, live))
  const account: PhoneAccount = {
    ...kept,
    ...live,
    ...details,
    id: kept?.id ?? newAccountId(),
    usedAt: Date.now(),
  }
  keepPhoneAccounts([
    account,
    ...accounts.filter(
      (other) => other.id !== account.id && !isRepaired(other, account),
    ),
  ])
}

/**
 * A local id for a new account. Not crypto.randomUUID(): a phone page
 * served over plain http on the church Wi-Fi is no secure context, where
 * it doesn't exist; getRandomValues does.
 */
function newAccountId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}
