import { isAllowedOrigin } from '../middleware/security'
import type { OAuthState } from '../types'

type OAuthStart = Pick<OAuthState, 'origin' | 'returnMode' | 'returnUrl'>

/** True when `url` parses and is served from exactly `origin`. */
function isOnOrigin(url: string, origin: string): boolean {
  try {
    return new URL(url).origin === origin
  } catch {
    return false
  }
}

/**
 * The church PC's own server, on whichever port it runs (the installed app,
 * a development or review build): `http://localhost:<port>` or
 * `http://127.0.0.1:<port>`. Only that computer can receive what is sent
 * there.
 */
function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    return (
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
      url.origin === origin
    )
  } catch {
    return false
  }
}

/**
 * Where an OAuth flow may hand its tokens back: the caller's allowed origin,
 * by postMessage, or a returnUrl on that same origin, by redirect. Allowed
 * are the configured origins and the PC's own server on any port. Returns
 * null for anything else, so tokens never leave them.
 */
export function parseOAuthStart(
  query: {
    origin: string | undefined
    mode: string | undefined
    returnUrl: string | undefined
  },
  allowedOrigins: string | undefined
): OAuthStart | null {
  const { origin, returnUrl } = query
  const returnMode = query.mode ?? 'postMessage'
  if (!origin) return null
  if (!isAllowedOrigin(origin, allowedOrigins) && !isLoopbackOrigin(origin)) {
    return null
  }
  if (returnMode === 'postMessage') return { origin, returnMode }
  if (returnMode !== 'redirect') return null
  if (returnUrl !== undefined && !isOnOrigin(returnUrl, origin)) return null
  return { origin, returnMode, returnUrl }
}
