import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { getLastSongShown } from '../service/songs'

/**
 * GET /api/songs/last-shown: the song shown last on the screens, by id and
 * title; `null` when none ever was. Needs `songs.view`.
 */
export function handleLastSongShownRoute(
  req: Request,
  url: URL,
  handleCors: (req: Request, res: Response) => Response,
  context: RequestContext | null,
): Response | null {
  if (req.method !== 'GET' || url.pathname !== '/api/songs/last-shown') {
    return null
  }
  if (!context) {
    return handleCors(
      req,
      Response.json({ error: 'Unauthorized' }, { status: 401 }),
    )
  }
  const denied = requirePermission('songs.view')(context)
  return handleCors(req, denied ?? Response.json({ data: getLastSongShown() }))
}
