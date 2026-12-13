import { getOAuthState } from 'better-auth/api'
import type { GenericEndpointContext } from 'better-auth'
import type { SyncStore } from '../sync/state/ChurchState'
import { openSignInFlow, type SignInFlow } from './signInFlow'

/** The header the email code page sends its sealed flow in. */
export const FLOW_HEADER = 'X-Church-Hub-Flow'

/**
 * The sign-in flow a new session is made for: from the callback URL our
 * start gave better-auth (a provider's callback), or the email code page's
 * header. Null for a sign-in outside a flow (the admin panel's).
 */
export async function sessionFlow(
  ctx: GenericEndpointContext | null,
  store: SyncStore
): Promise<SignInFlow | null> {
  const sealed =
    ctx?.path === '/sign-in/email-otp'
      ? ctx.request?.headers.get(FLOW_HEADER)
      : flowOfCallback((await getOAuthState())?.callbackURL)
  return sealed ? openSignInFlow(sealed, store.secret) : null
}

/** The sealed flow in `<base>/sync/auth/finish?flow=…`, the callback our start names. */
function flowOfCallback(callbackUrl: unknown): string | null {
  if (typeof callbackUrl !== 'string') return null
  const url = new URL(callbackUrl)
  return url.pathname.endsWith('/sync/auth/finish') ? url.searchParams.get('flow') : null
}
