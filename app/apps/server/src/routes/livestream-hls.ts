import { READ_LIVESTREAM } from './livestream-permissions'
import {
  type CheckPermission,
  checkRoutePermission,
  type RoutePermission,
} from '../middleware/route-permissions'
import {
  getHlsConfig,
  getHlsStatus,
  type HlsConfigInput,
  testHlsStorage,
  toHlsConfigView,
  upsertHlsConfig,
} from '../service/livestream/hls'
import { toErrorMessage } from '../utils/toErrorMessage'

type HandleCors = (req: Request, res: Response) => Response

const HLS = '/api/livestream/hls'

const HLS_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${HLS}/config`, permission: READ_LIVESTREAM },
  { method: 'PUT', path: `${HLS}/config`, permission: 'settings.edit' },
  { method: 'POST', path: `${HLS}/test`, permission: 'settings.edit' },
  { method: 'GET', path: `${HLS}/status`, permission: READ_LIVESTREAM },
]

/**
 * HLS & S3: the bucket each livestream uploads to, and the running upload.
 *
 * - GET  /api/livestream/hls/config   the bucket and whether it is on, without its secret (livestream.use or settings.view)
 * - PUT  /api/livestream/hls/config   save them; an empty secret keeps the saved one, for the same endpoint (settings.edit)
 * - POST /api/livestream/hls/test     write and delete a tiny object with the form's bucket (settings.edit)
 * - GET  /api/livestream/hls/status   the latest stream's upload: folder, HLS URL, segments up and waiting, last error (livestream.use or settings.view)
 */
export async function handleLivestreamHlsRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  if (!url.pathname.startsWith(`${HLS}/`)) return null
  const refused = checkRoutePermission(
    req,
    url.pathname,
    HLS_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)

  const respond = (status: number, payload: unknown) =>
    handleCors(req, Response.json(payload, { status }))
  const readInput = async () =>
    ((await req.json().catch(() => null)) ?? {}) as HlsConfigInput

  if (url.pathname === `${HLS}/config` && req.method === 'GET') {
    const config = getHlsConfig()
    return respond(200, { data: config ? await toHlsConfigView(config) : null })
  }
  if (url.pathname === `${HLS}/config` && req.method === 'PUT') {
    try {
      return respond(200, {
        data: await toHlsConfigView(upsertHlsConfig(await readInput())),
      })
    } catch (error) {
      return respond(400, { error: toErrorMessage(error) })
    }
  }
  if (url.pathname === `${HLS}/test`) {
    try {
      return respond(200, { data: await testHlsStorage(await readInput()) })
    } catch (error) {
      return respond(400, { error: toErrorMessage(error) })
    }
  }
  // GET /status: the only route left in the table.
  return respond(200, { data: getHlsStatus() })
}
