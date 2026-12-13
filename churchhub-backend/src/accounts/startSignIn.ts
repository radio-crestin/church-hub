import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'
import { accountsOf } from './accountsOf'
import { isExpired, openSignInFlow } from './signInFlow'

/** The backend's own page a person signs in on with a code sent to their email. */
export const codePageUrl = (base: string, sealed: string): string =>
  `${base}/sync/auth/email?flow=${sealed}`

/** The address that starts a sealed sign-in, for a client to open. */
export const signInStartUrl = (base: string, sealed: string): string =>
  `${base}/sync/auth/start?flow=${sealed}`

/**
 * Starts a sealed sign-in: to Google or Apple through better-auth, or to
 * the email code page; all come back to /sync/auth/finish with the same
 * flow.
 */
export async function startSignIn(env: Bindings, requestUrl: string, sealed: string | undefined) {
  const flow = sealed ? await openSignInFlow(sealed, createSyncStore(env).secret) : null
  if (!sealed || !flow || isExpired(flow)) throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  const base = publicBaseUrl(env, requestUrl)
  if (flow.provider === 'email') return Response.redirect(codePageUrl(base, sealed), 302)
  const finish = `${base}/sync/auth/finish?flow=${sealed}`
  return accountsOf(env, requestUrl).startSocialSignIn(flow.provider, finish)
}
