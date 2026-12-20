import { isSameAccount } from './isSameAccount'
import { livePhoneAccount } from './livePhoneAccount'
import { listPhoneAccounts } from './phoneAccountStore'

/** The remembered account the phone connects to now, if any. */
export function currentPhoneAccount() {
  const live = livePhoneAccount()
  if (!live) return null
  return listPhoneAccounts().find((kept) => isSameAccount(kept, live)) ?? null
}
