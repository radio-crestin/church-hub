import { routingUsers } from '../service/mixing/routing/routingUsers'

/** /api/mixing/routing: what Church Hub relies on in the console's routing (Routing & FX › In/Out). */
export async function answerMixingRouting(
  req: Request,
  url: URL,
): Promise<Response | null> {
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /api/mixing/routing/users':
      return Response.json({ data: await routingUsers() })
    default:
      return null
  }
}
