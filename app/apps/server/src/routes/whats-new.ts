import type { RequestContext } from '../middleware/types'
import { fetchReleaseMedia } from '../service/whats-new'

const FILE_PATH = /^\/api\/whats-new\/([^/]+)\/([^/]+)$/

/**
 * GET|HEAD /api/whats-new/:version/:file — the video ("whats-new-en.mp4",
 * "whats-new-ro.mp4") that explains a version and its picture (".jpg"),
 * from the hub's copy of the version's release (Range aware). For anyone signed in.
 */
export async function handleWhatsNewRoutes(
  req: Request,
  url: URL,
  context: RequestContext | null,
): Promise<Response | null> {
  const [, version, file] = url.pathname.match(FILE_PATH) ?? []
  if (!version || !file) return null
  if (req.method !== 'GET' && req.method !== 'HEAD') return null
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  return fetchReleaseMedia(version, file, req)
}
