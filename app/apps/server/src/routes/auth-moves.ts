import { contextForUserToken } from '../middleware/auth'
import { finishMove, startMove } from '../service/device-sign-ins/movedSignIns'
import { tradeSignIn } from '../service/device-sign-ins/tradeSignIn'

const FINISH = /^\/api\/auth\/moves\/([\w-]+)$/

const refused = () =>
  Response.json({ error: 'This sign-in no longer works' }, { status: 401 })

const answer = (token: string | null, name: string | null) =>
  Response.json({ data: { token, name } })

/** The sign-in a device keeps for the one its browser kept as a cookie. */
async function keepInstead(token: string): Promise<Response> {
  const traded = await tradeSignIn(token)
  if (traded) return answer(traded.keep(), traded.userName)
  // A screen's link ends by itself within a day: it goes on as it is.
  const context = await contextForUserToken(token)
  return context?.screenLink ? answer(token, null) : refused()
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
    return token ? keepInstead(token) : refused()
  }
  if (url.pathname !== '/api/auth/link-sign-in') return null
  const body = (await req.json().catch(() => null)) as {
    token?: unknown
    confirmed?: unknown
  } | null
  const traded =
    typeof body?.token === 'string' ? await tradeSignIn(body.token) : null
  if (!traded) return refused()
  return answer(
    body?.confirmed === true ? traded.keep() : null,
    traded.userName,
  )
}
