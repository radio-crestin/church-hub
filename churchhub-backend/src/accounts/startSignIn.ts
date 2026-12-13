import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import { accountsOf } from './accountsOf'
import { isExpired, openSignInFlow } from './signInFlow'

/** The address that starts a sealed sign-in, for a client to open. */
export const signInStartUrl = (base: string, sealed: string): string =>
  `${base}/sync/auth/start?flow=${sealed}`

/**
 * Starts a sealed sign-in: to Google or Apple through better-auth, which
 * comes back to /sync/auth/finish with the same flow.
 */
export async function startSignIn(env: Bindings, requestUrl: string, sealed: string | undefined) {
  const flow = sealed ? await openSignInFlow(sealed, createSyncStore(env).secret) : null
  if (!sealed || !flow || isExpired(flow)) throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  const finish = `${publicBaseUrl(env, requestUrl)}/sync/auth/finish?flow=${sealed}`
  return accountsOf(env, requestUrl).startSocialSignIn(flow.provider, finish)
}
