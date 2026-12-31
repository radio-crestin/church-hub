import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { clearSongsShown, listSongsShown } from '../service/songs-shown'

/**
 * The history of the songs shown on the screens.
 *
 * - GET    /api/songs-shown?search=&after=   a page of it, newest first
 * - DELETE /api/songs-shown                  empties it
 *
 * Reading needs `songs.view`; emptying it needs `control_room.control`.
 */
export function handleSongsShownRoutes(
  req: Request,
  url: URL,
  handleCors: (req: Request, res: Response) => Response,
  context: RequestContext | null,
): Response | null {
  if (url.pathname !== '/api/songs-shown') return null
  if (req.method !== 'GET' && req.method !== 'DELETE') return null
  if (!context) {
    return handleCors(
      req,
      Response.json({ error: 'Unauthorized' }, { status: 401 }),
    )
  }
  const isRead = req.method === 'GET'
  const denied = requirePermission(
    isRead ? 'songs.view' : 'control_room.control',
  )(context)
  if (denied) return handleCors(req, denied)
  if (isRead) {
    const data = listSongsShown({
      search: url.searchParams.get('search') ?? undefined,
      after: url.searchParams.get('after') ?? undefined,
    })
    return handleCors(req, Response.json({ data }))
  }
  clearSongsShown()
  return handleCors(req, Response.json({ success: true }))
}
