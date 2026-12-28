import {
  authMiddleware,
  contextForUserToken,
  LOCAL_DISPLAY_CONTEXT,
} from '../middleware/auth'
import type { AuthResult } from '../middleware/types'

/** A Monitor audio listener's socket: the one API route whose sign-in may come in its address. */
export const MONITOR_STREAM_PATH = '/api/mixing/monitor/stream'

/**
 * Who opens a listener's socket: whom its cookie or header signs in, as any
 * request, else whom its `?token=` does, as on /ws. A browser can't set
 * headers on a WebSocket, and there is no cookie over the internet (the
 * tunnel) or in the desktop app on macOS.
 */
export async function listenerSignIn(
  req: Request,
  url: URL,
): Promise<AuthResult> {
  const auth = await authMiddleware(req)
  if (auth.context && auth.context !== LOCAL_DISPLAY_CONTEXT) return auth
  const token = url.searchParams.get('token')
  const context = token ? await contextForUserToken(token) : null
  return context ? { response: null, context } : auth
}
