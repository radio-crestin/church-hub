import type { RequestContext } from '../middleware'
import { contextForUserToken } from '../middleware/auth'
import { createDeviceSignIn } from '../service/device-sign-ins'
import { finishMove, startMove } from '../service/device-sign-ins/movedSignIns'
import { directCodeUserId } from '../service/direct-link/directCodes'
import { getUserById } from '../service/users'

const FINISH = /^\/api\/auth\/moves\/([\w-]+)$/

const refused = () =>
  Response.json({ error: 'This sign-in no longer works' }, { status: 401 })

const signedIn = (context: RequestContext, token: string) =>
  Response.json({
    data: {
      token,
      name: context.userId ? (getUserById(context.userId)?.name ?? null) : null,
    },
  })

/** The sign-in a device keeps from now on, for one it had: null, it is no longer one. */
async function renew(token: string): Promise<Response> {
  const context = await contextForUserToken(token)
  if (!context) return refused()
  // A screen's link ends by itself within a day: it goes on as it is.
  if (context.screenLink || !context.userId) return signedIn(context, token)
  return signedIn(context, createDeviceSignIn(context.userId))
}

/**
 * How a device on the direct link's open page gets a sign-in of its own,
 * inside the encrypted link (public: what they take is the proof):
 * - POST /api/auth/moves            → { data: { code } }: a move for the
 *   cookie the browser kept from before (service/device-sign-ins)
 * - POST /api/auth/moves/{code}     → { data: { token, name } }: what it brought
 * - POST /api/auth/link-sign-in     { token, confirmed? } → a sign-in link
 *   opened on that page: who it signs in, and once confirmed, the sign-in
 */
export async function handleAuthMoveRoutes(
  req: Request,
  url: URL,
): Promise<Response | null> {
  if (req.method !== 'POST') return null
  if (url.pathname === '/api/auth/moves') {
    return Response.json({ data: { code: startMove() } })
  }
  const code = url.pathname.match(FINISH)?.[1]
  if (code) {
    const token = finishMove(code)
    return token ? renew(token) : refused()
  }
  if (url.pathname !== '/api/auth/link-sign-in') return null
  const body = (await req.json().catch(() => null)) as {
    token?: unknown
    confirmed?: unknown
  } | null
  if (typeof body?.token !== 'string') return refused()
  const userId =
    directCodeUserId(body.token) ??
    (await contextForUserToken(body.token))?.userId
  if (!userId) return refused()
  const token = body.confirmed === true ? createDeviceSignIn(userId) : null
  const name = getUserById(userId)?.name ?? null
  return Response.json({ data: { token, name } })
}
