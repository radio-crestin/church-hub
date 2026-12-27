import { holdsPermission, requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import {
  deleteAllNotifications,
  deleteNotification,
  listNotifications,
  NOTIFICATION_KINDS,
  NOTIFICATION_PERMISSION,
  upsertNotification,
  upsertNotificationRead,
  upsertNotificationsRead,
} from '../service/notifications'

type HandleCors = (req: Request, res: Response) => Response

const NOTIFICATION_PATH = /^\/api\/notifications\/([^/]+)$/
const READ_PATH = /^\/api\/notifications\/([^/]+)\/read$/
const VERSION = /^[\w.+-]{1,40}$/

/**
 * The notifications history (the last 60 days), for any signed-in user, of
 * the kinds the user may act on (NOTIFICATION_PERMISSION): the others are
 * neither listed nor read or removed by them.
 *
 * - GET    /api/notifications              every notification, newest first
 * - POST   /api/notifications/read         mark them all read
 * - POST   /api/notifications/:id/read     mark one read (the user clicked it)
 * - POST   /api/notifications/app-update   record a new app version `{ version, movesToAppleSilicon? }` (settings.edit)
 * - DELETE /api/notifications              remove all (those the user sees)
 * - DELETE /api/notifications/:id          remove one
 */
export async function handleNotificationRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!pathname.startsWith('/api/notifications')) return null

  const respond = (status: number, payload: unknown): Response =>
    handleCors(
      req,
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  if (!context) return respond(401, { error: 'Unauthorized' })

  const kinds = NOTIFICATION_KINDS.filter((kind) =>
    holdsPermission(context, NOTIFICATION_PERMISSION[kind]),
  )

  if (req.method === 'GET' && pathname === '/api/notifications') {
    const notifications = listNotifications().filter((n) =>
      kinds.includes(n.kind),
    )
    return respond(200, { data: notifications })
  }

  if (req.method === 'DELETE' && pathname === '/api/notifications') {
    const removed = deleteAllNotifications(kinds)
    return respond(200, { data: { removed } })
  }

  if (req.method === 'POST' && pathname === '/api/notifications/read') {
    upsertNotificationsRead(kinds)
    return respond(200, { data: { ok: true } })
  }

  if (req.method === 'POST' && pathname === '/api/notifications/app-update') {
    const denied = requirePermission(NOTIFICATION_PERMISSION['app-update'])(
      context,
    )
    if (denied) return handleCors(req, denied)
    const body = (await req.json().catch(() => null)) as {
      version?: unknown
      movesToAppleSilicon?: unknown
    } | null
    const version = body?.version
    if (typeof version !== 'string' || !VERSION.test(version)) {
      return respond(400, { error: 'version must be a version number' })
    }
    // The same version may already be in the history as an update.
    const movesToAppleSilicon = body?.movesToAppleSilicon === true
    upsertNotification({
      id: `app-update:${version}${movesToAppleSilicon ? ':apple-silicon' : ''}`,
      kind: 'app-update',
      data: { version, ...(movesToAppleSilicon && { movesToAppleSilicon }) },
    })
    return respond(200, { data: { ok: true } })
  }

  // Ids hold a ':', so clients send them encoded.
  const encodedReadId = pathname.match(READ_PATH)?.[1]
  if (req.method === 'POST' && encodedReadId) {
    const id = decodeId(encodedReadId)
    if (id === null) return respond(400, { error: 'Not a notification id' })
    upsertNotificationRead(id, kinds)
    return respond(200, { data: { ok: true } })
  }

  const encodedId = pathname.match(NOTIFICATION_PATH)?.[1]
  if (req.method === 'DELETE' && encodedId) {
    const id = decodeId(encodedId)
    if (id === null) return respond(400, { error: 'Not a notification id' })
    return deleteNotification(id, kinds)
      ? respond(200, { data: { ok: true } })
      : respond(404, { error: 'Notification not found' })
  }

  return null
}

function decodeId(encoded: string): string | null {
  try {
    return decodeURIComponent(encoded)
  } catch {
    return null
  }
}
