import {
  authMiddleware,
  contextForUserToken,
  LOCAL_DISPLAY_CONTEXT,
} from '../middleware/auth'
import type { AuthResult } from '../middleware/types'

/**
 * The only API routes whose sign-in may come in their address: a Listen
 * listener's socket, a shared screen's, and a web page's input and live
 * picture. A browser can't set headers on a WebSocket or an <img>, and there
 * is no cookie inside the encrypted link or in the desktop app on macOS.
 */
const ROUTES =
  /^\/api\/(mixing\/monitor\/stream|screen-share\/stream|web-pages\/[0-9a-f-]{36}\/(input|stream|stream\.mjpg))$/

export const mayCarryToken = (req: Request, url: URL) =>
  req.method === 'GET' && ROUTES.test(url.pathname)

/**
 * Who opens such a route: whom its cookie or header signs in, as any request,
 * else whom its `?token=` does, as on /ws.
 */
export async function socketSignIn(
  req: Request,
  url: URL,
): Promise<AuthResult> {
  const auth = await authMiddleware(req)
  if (auth.context && auth.context !== LOCAL_DISPLAY_CONTEXT) return auth
  const token = url.searchParams.get('token')
  const context = token ? await contextForUserToken(token) : null
  return context ? { response: null, context } : auth
}
