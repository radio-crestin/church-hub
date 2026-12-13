import { hashToken } from '../sync/hashToken'
import type { SyncStore } from '../sync/state/ChurchState'
import type { Bindings } from '../types'

/** What the derived secret is for, so no other HMAC of SYNC_SECRET ever equals it. */
const DERIVED_LABEL = 'church-hub better-auth v1'

let derivedLogged = false

/**
 * better-auth's secret, which encrypts its session, state and account
 * cookies: BETTER_AUTH_SECRET, else HMAC-SHA-256(SYNC_SECRET, a label of
 * its own), the same on every replica and restart, so a deployment needs
 * no new secret and never fails to start for it. Setting
 * BETTER_AUTH_SECRET later signs everyone out once.
 */
export async function accountsSecret(env: Bindings, store: SyncStore): Promise<string> {
  if (env.BETTER_AUTH_SECRET) return env.BETTER_AUTH_SECRET
  if (!derivedLogged) {
    derivedLogged = true
    console.info('[accounts] BETTER_AUTH_SECRET is unset: better-auth uses a secret derived from SYNC_SECRET')
  }
  return hashToken(DERIVED_LABEL, store.secret)
}
