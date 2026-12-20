import type { PhoneAccount } from '../types'

const STORAGE_KEY = 'church-hub-phone-accounts'

/** Every account the phone remembers, the latest opened first. */
export function listPhoneAccounts(): PhoneAccount[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return (stored as PhoneAccount[]).sort((a, b) => b.usedAt - a.usedAt)
  } catch {
    return []
  }
}

export function keepPhoneAccounts(accounts: PhoneAccount[]): void {
  if (accounts.length === 0) localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts))
}
