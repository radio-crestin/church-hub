import { combinedAuthMiddleware, requestUserToken } from '../middleware/auth'
import { mayActAs } from '../middleware/mayActAs'
import type { CheckPermission } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { isOldSignIn } from '../service/device-sign-ins'
import {
  describeOldSignIns,
  removeOldSignIns,
} from '../service/device-sign-ins/oldSignIns'
import { describeDirectLink } from '../service/direct-link'
import { makeDirectCode } from '../service/direct-link/directCodes'
import { turnOnLanAccess } from '../service/lan-access'

/**
 * GET /api/direct-link, for a request that came encrypted or from this
 * computer: { data: { needed: false, link, renew } }. `link` is how a
 * signed-in device calls this computer on the church network without the
 * relay, to keep for a day with no internet; null when nobody is signed in.
 * `renew`: its sign-in is from before the network was encrypted, and it can
 * have one of its own instead (POST /api/auth/link-sign-in).
 */
export async function handleDirectLinkRoute(req: Request): Promise<Response> {
  const { context } = await combinedAuthMiddleware(req)
  const link = context?.userId ? await describeDirectLink() : null
  const token = requestUserToken(req)
  const renew = context?.openSignIn === true && !!token && isOldSignIn(token)
  return Response.json(
    { data: { needed: false, link, renew } },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/**
 * The direct link's codes, and the ones from before the network was
 * encrypted (Settings › Phones):
 * - POST   /api/direct-link/codes { userId } → { code, expiresAt }: signs a
 *   device on the church network in, with no internet (users.edit)
 * - GET    /api/old-sign-ins → { count, lastUsedAt } (users.view)
 * - DELETE /api/old-sign-ins → ends them all (users.edit)
 */
export async function handleDirectSignInRoutes(
  req: Request,
  url: URL,
  checkPermission: CheckPermission,
  caller: RequestContext | null,
): Promise<Response | null> {
  if (url.pathname === '/api/direct-link/codes' && req.method === 'POST') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    const body = (await req.json().catch(() => null)) as {
      userId?: unknown
    } | null
    if (typeof body?.userId !== 'number') {
      return Response.json({ error: 'userId is a user id' }, { status: 400 })
    }
    if (!mayActAs(caller, body.userId)) {
      return Response.json(
        { error: 'The user holds permissions you lack', code: 'not_allowed' },
        { status: 403 },
      )
    }
    await turnOnLanAccess()
    return Response.json({ data: makeDirectCode(body.userId) }, { status: 201 })
  }
  if (url.pathname !== '/api/old-sign-ins') return null
  if (req.method === 'GET') {
    return (
      checkPermission('users.view') ??
      Response.json({ data: describeOldSignIns() })
    )
  }
  if (req.method !== 'DELETE') return null
  const denied = checkPermission('users.edit')
  if (denied) return denied
  removeOldSignIns()
  return Response.json({ data: describeOldSignIns() })
}
