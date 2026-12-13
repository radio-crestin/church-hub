import { hashToken } from '../sync/hashToken'
import type { SyncStore } from '../sync/state/ChurchState'
import type { Bindings } from '../types'

/**
 * better-auth's secret, which encrypts its session, state and account
 * cookies: BETTER_AUTH_SECRET, else one derived from SYNC_SECRET for
 * better-auth alone (the same on every replica and restart), so a
 * deployment needs no new secret. Setting BETTER_AUTH_SECRET later signs
 * everyone out once.
 */
export async function accountsSecret(env: Bindings, store: SyncStore): Promise<string> {
  return env.BETTER_AUTH_SECRET || hashToken('derived-secret:better-auth:v1', store.secret)
}
