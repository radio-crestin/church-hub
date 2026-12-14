import {
  contextForUserToken,
  LOCAL_DISPLAY_CONTEXT,
  requestUserToken,
} from '../middleware/auth'
import { holdsPermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import type { Permission } from '../service/users'

/** How long a socket's account holds before it is looked up again. */
const RECHECK_MS = 2000

/** What a socket signs in with, kept from its upgrade request. */
export interface SocketCredentials {
  /** Its `user_auth` tokens, the cookie's first, then `?token=`. */
  tokens?: string[]
  /** Opened from this machine (loopback peer): the desktop app's own windows. */
  local?: boolean
}

/**
 * The tokens a socket opens with: its session cookie (or header), else
 * `?token=`, since a browser can't set headers on a WebSocket and the
 * desktop app on macOS keeps no cookie.
 */
export function socketTokens(req: Request, url: URL): string[] {
  const tokens = [requestUserToken(req), url.searchParams.get('token')]
  return tokens.filter((token): token is string => !!token)
}

/**
 * Who a socket is now, as a REST request with the same credentials would
 * be: the first token that signs someone in, else this machine's windows
 * read only, else nobody (null).
 */
async function socketContext(
  credentials: SocketCredentials,
): Promise<RequestContext | null> {
  for (const token of credentials.tokens ?? []) {
    const context = await contextForUserToken(token)
    if (context) return context
  }
  return credentials.local ? LOCAL_DISPLAY_CONTEXT : null
}

const checked = new WeakMap<
  SocketCredentials,
  { at: number; context: RequestContext | null }
>()

/**
 * Whether a socket's account holds any of these permissions, looked up
 * again after RECHECK_MS: a permission taken away, a phone signed out or an
 * account turned off counts without the socket reconnecting.
 */
export async function socketHolds(
  credentials: SocketCredentials,
  permissions: readonly Permission[],
): Promise<boolean> {
  const known = checked.get(credentials)
  let context = known?.context ?? null
  if (!known || Date.now() - known.at >= RECHECK_MS) {
    context = await socketContext(credentials)
    checked.set(credentials, { at: Date.now(), context })
  }
  return permissions.some((permission) => holdsPermission(context, permission))
}
