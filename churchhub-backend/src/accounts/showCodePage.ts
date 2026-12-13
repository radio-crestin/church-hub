import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { emailPage } from './emailPage/emailPage'
import { isExpired, openSignInFlow } from './signInFlow'

/**
 * The email code page of a sealed email sign-in, under its own CSP (the
 * page's styles and script by a per-response nonce, calls to this origin
 * only); 400 for a flow that isn't one, or is too old.
 */
export async function showCodePage(env: Bindings, sealed: string | undefined): Promise<Response> {
  const flow = sealed ? await openSignInFlow(sealed, createSyncStore(env).secret) : null
  if (!sealed || !flow || isExpired(flow) || flow.provider !== 'email') {
    throw new SyncError(400, 'invalid_request', 'Invalid or expired sign-in')
  }
  const nonce = crypto.randomUUID().replace(/-/g, '')
  return new Response(emailPage(nonce, sealed), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
    },
  })
}
