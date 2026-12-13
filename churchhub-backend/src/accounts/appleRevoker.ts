import { readAccount } from '../sync/account/accountRecord'
import { appleSettings } from '../sync/apple/appleSettings'
import { revokeAppleGrant } from '../sync/apple/revokeAppleGrant'
import type { SyncStore } from '../sync/state/ChurchState'
import type { Bindings } from '../types'
import type { AccountSession } from './Accounts'

/**
 * For an Apple login: ends its grant with the refresh token its sign-in
 * left, read now, before a deletion forgets the record. False when there
 * is none or Apple refused.
 */
export async function appleRevoker(
  env: Bindings,
  store: SyncStore,
  session: AccountSession
): Promise<(() => Promise<boolean>) | undefined> {
  if (session.provider !== 'apple') return undefined
  const refreshToken = (await readAccount(store, session.subject))?.refreshToken
  return async () => !!refreshToken && revokeAppleGrant(appleSettings(env), refreshToken)
}
