import { combinedAuthMiddleware } from '../middleware/auth'
import { describeDirectLink } from '../service/direct-link'

/**
 * GET /api/direct-link, for a request that came encrypted or from this
 * computer: { data: { needed: false, link } }. `link` is how a signed-in
 * device calls this computer on the church network without the relay, to
 * keep for a day with no internet; null when nobody is signed in.
 */
export async function handleDirectLinkRoute(req: Request): Promise<Response> {
  const { context } = await combinedAuthMiddleware(req)
  const link = context?.userId ? await describeDirectLink() : null
  return Response.json(
    { data: { needed: false, link } },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
