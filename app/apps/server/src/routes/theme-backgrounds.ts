import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import { BackgroundMediaError } from '../service/background-media/BackgroundMediaError'
import { THEME_BACKGROUNDS_URL_PREFIX } from '../service/slide-templates/theme-backgrounds/constants'
import {
  downloadMovingBackground,
  getMovingBackgroundStates,
} from '../service/slide-templates/theme-backgrounds/movingBackgroundDownloads'
import { serveThemeBackground } from '../service/slide-templates/theme-backgrounds/serveThemeBackground'
import { createLogger } from '../utils/logger'

type HandleCors = (req: Request, res: Response) => Response

const logger = createLogger('theme-backgrounds')

const FILE_PATH_REGEX = /^\/api\/media\/theme-backgrounds\/([^/]+)$/
const DOWNLOAD_PATH_REGEX =
  /^\/api\/media\/theme-backgrounds\/([^/]+)\/download$/

/**
 * The built-in themes' photos and videos (read-only), for who sees the
 * displays (`displays.view`), like the uploaded backgrounds, so projector
 * windows load them.
 *
 * - GET|HEAD /api/media/theme-backgrounds/:file  one of them (Range aware);
 *   a moving background not on this PC yet: 503, and its download starts
 * - GET  /api/media/theme-backgrounds            where each moving background is
 * - POST /api/media/theme-backgrounds/:name/download  download one a
 *   church chose: answers once it is here, or 502
 */
export async function handleThemeBackgroundRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  const isList =
    pathname === THEME_BACKGROUNDS_URL_PREFIX && req.method === 'GET'
  const chosen =
    req.method === 'POST' && pathname.match(DOWNLOAD_PATH_REGEX)?.[1]
  const fileName =
    (req.method === 'GET' || req.method === 'HEAD') &&
    pathname.match(FILE_PATH_REGEX)?.[1]
  if (!isList && !chosen && !fileName) return null

  const respond = (status: number, payload: unknown): Response =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  if (!context) return respond(401, { error: 'Unauthorized' })
  const denied = requirePermission('displays.view')(context)
  if (denied) return handleCors(req, denied)

  if (isList) return respond(200, { data: getMovingBackgroundStates() })
  if (chosen) {
    const state = await downloadMovingBackground(chosen)
    if (!state) return respond(404, { error: 'No such moving background' })
    return state.status === 'ready'
      ? respond(200, { data: state })
      : respond(502, { error: 'The moving background could not be downloaded' })
  }

  try {
    const response = await serveThemeBackground(
      decodeURIComponent(fileName as string),
      req.headers.get('Range'),
      req.method === 'HEAD',
    )
    return handleCors(req, response)
  } catch (error) {
    if (error instanceof BackgroundMediaError) {
      return respond(error.status, { error: error.message })
    }
    logger.error(`${req.method} ${pathname} failed: ${error}`)
    return respond(500, { error: 'Theme background request failed' })
  }
}
