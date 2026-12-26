import {
  requireAnyPermission,
  requirePermission,
} from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  BACKGROUND_MEDIA_URL_PREFIX,
  BackgroundMediaError,
  deleteBackgroundMedia,
  listBackgroundMedia,
  requestCloudMediaUpload,
  saveBackgroundMedia,
  serveBackgroundMedia,
  serveMediaStill,
} from '../service/background-media'
import { syncCloudMedia } from '../service/cloud-media/syncCloudMedia'
import type { Permission } from '../service/users'
import { createLogger } from '../utils/logger'

type HandleCors = (req: Request, res: Response) => Response

const logger = createLogger('background-media')

/** Who may load a file: what shows it (screens, songs, programs). */
const MEDIA_VIEWERS: Permission[] = [
  'displays.view',
  'songs.view',
  'programs.view',
]

const MEDIA_ITEM_PATH_REGEX = /^\/api\/media\/backgrounds\/([^/]+)$/
const MEDIA_STILL_PATH_REGEX = /^\/api\/media\/backgrounds\/([^/]+)\/still$/

/**
 * Screen background uploads (images/videos shown behind presentation content).
 *
 * - POST   /api/media/backgrounds          raw file body → 201 BackgroundMedia
 *   (kept here, then put in the church's storage by the media sync)
 * - POST   /api/media/backgrounds/uploads  { hash, size, type } → { media } or
 *   { upload } (presigned PUT to the church's bucket; ask again after it)
 * - GET    /api/media/backgrounds          list, newest first
 * - GET    /api/media/backgrounds/:id      file bytes (Range/HEAD supported),
 *   or a 307 to the church's copy
 * - GET    /api/media/backgrounds/:id/still  a small WebP of its first frame
 * - DELETE /api/media/backgrounds/:id
 *
 * The list needs `displays.view` — the same permission `GET /api/screens/:id`
 * requires, so every display that can load a screen config (including
 * cookie-less localhost projector windows, which get the view-only
 * permission set) can load the backgrounds it references via <img>/<video>.
 * A file is also shown to whoever sees the songs or programs naming it (a
 * phone over WebRTC showing a song's background). Writes need
 * `displays.edit`, like the screen config updates that store the returned URL.
 */
export async function handleBackgroundMediaRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (
    pathname !== BACKGROUND_MEDIA_URL_PREFIX &&
    !pathname.startsWith(`${BACKGROUND_MEDIA_URL_PREFIX}/`)
  ) {
    return null
  }

  const respond = (status: number, payload: unknown): Response =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

  const checkPermission = (permission: Permission): Response | null => {
    if (!context) {
      return respond(401, { error: 'Unauthorized' })
    }
    const denied = requirePermission(permission)(context)
    return denied ? handleCors(req, denied) : null
  }

  const itemId = pathname.match(MEDIA_ITEM_PATH_REGEX)?.[1]
  const stillId = pathname.match(MEDIA_STILL_PATH_REGEX)?.[1]

  try {
    // POST /api/media/backgrounds - Upload a background (raw body)
    if (req.method === 'POST' && pathname === BACKGROUND_MEDIA_URL_PREFIX) {
      const permError = checkPermission('displays.edit')
      if (permError) return permError

      const media = await saveBackgroundMedia({
        body: req.body,
        contentType: req.headers.get('Content-Type'),
        contentLength: req.headers.get('Content-Length'),
        originalName: url.searchParams.get('name'),
      })
      void syncCloudMedia()
      return respond(201, { data: media })
    }

    // POST /api/media/backgrounds/uploads - Upload straight to the church's storage
    if (
      req.method === 'POST' &&
      pathname === `${BACKGROUND_MEDIA_URL_PREFIX}/uploads`
    ) {
      const permError = checkPermission('displays.edit')
      if (permError) return permError

      const body = await req.json().catch(() => null)
      return respond(200, { data: await requestCloudMediaUpload(body) })
    }

    // GET /api/media/backgrounds - List uploaded backgrounds
    if (req.method === 'GET' && pathname === BACKGROUND_MEDIA_URL_PREFIX) {
      const permError = checkPermission('displays.view')
      if (permError) return permError

      return respond(200, { data: await listBackgroundMedia() })
    }

    // GET|HEAD /api/media/backgrounds/:id - Serve the file (Range aware)
    if ((req.method === 'GET' || req.method === 'HEAD') && itemId) {
      if (!context) return respond(401, { error: 'Unauthorized' })
      const denied = requireAnyPermission(MEDIA_VIEWERS)(context)
      if (denied) return handleCors(req, denied)

      const response = await serveBackgroundMedia(
        itemId,
        req.headers.get('Range'),
        req.method === 'HEAD',
      )
      return handleCors(req, response)
    }

    // GET /api/media/backgrounds/:id/still - Serve its small picture
    if (req.method === 'GET' && stillId) {
      if (!context) return respond(401, { error: 'Unauthorized' })
      const denied = requireAnyPermission(MEDIA_VIEWERS)(context)
      if (denied) return handleCors(req, denied)

      return handleCors(req, await serveMediaStill(stillId))
    }

    // DELETE /api/media/backgrounds/:id - Delete a background
    if (req.method === 'DELETE' && itemId) {
      const permError = checkPermission('displays.edit')
      if (permError) return permError

      await deleteBackgroundMedia(itemId)
      return respond(200, { data: { success: true } })
    }
  } catch (error) {
    if (error instanceof BackgroundMediaError) {
      return respond(error.status, { error: error.message, ...error.details })
    }
    logger.error(`${req.method} ${pathname} failed: ${error}`)
    return respond(500, { error: 'Background media request failed' })
  }

  return null
}
