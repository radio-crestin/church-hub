import {
  listSharedScreens,
  shareScreen,
  showShareQr,
  unshareScreen,
} from '../service/shared-screens'
import type { Permission } from '../service/users/types'

/** Who manages the screens shares them. */
const SHARE_PERMISSION: Permission = 'displays.edit'
/** The longest a link may last before it must be made again: a month. */
const MAX_HOURS = 24 * 31

function parseShareInput(body: unknown) {
  const { screenId, expiresInHours, followHidden } = (body ?? {}) as Record<
    string,
    unknown
  >
  if (typeof screenId !== 'number' || !Number.isInteger(screenId)) return null
  const hours =
    expiresInHours === null || expiresInHours === undefined
      ? null
      : expiresInHours
  if (
    hours !== null &&
    (typeof hours !== 'number' || !(hours > 0) || hours > MAX_HOURS)
  ) {
    return null
  }
  return {
    screenId,
    expiresInHours: hours,
    followHidden: followHidden !== false,
  }
}

function parseQrInput(body: unknown) {
  const { screenId, shown } = (body ?? {}) as Record<string, unknown>
  if (typeof screenId !== 'number' || !Number.isInteger(screenId)) return null
  if (typeof shown !== 'boolean') return null
  return { screenId, shown }
}

/**
 * Shared screens (T-3028): a link anyone watches one of the church's screens
 * live with, in a browser, through the relay (or this PC, for a few).
 * GET    /api/shared-screens[?screenId=]  → the links that stand, with viewers
 * POST   /api/shared-screens              { screenId, expiresInHours, followHidden } → the link
 * DELETE /api/shared-screens/:id          → revokes it
 * PUT    /api/shared-screens/qr           { screenId, shown } → the screen
 *        shows its newest link as a QR code instead of its content, or not
 * All need displays.edit.
 */
export async function handleSharedScreenRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!pathname.startsWith('/api/shared-screens')) return null
  const denied = checkPermission(SHARE_PERMISSION)
  if (denied) return denied

  if (pathname === '/api/shared-screens' && req.method === 'GET') {
    const screenId = url.searchParams.get('screenId')
    return Response.json({
      data: await listSharedScreens(screenId ? Number(screenId) : undefined),
    })
  }

  if (pathname === '/api/shared-screens' && req.method === 'POST') {
    const input = parseShareInput(await req.json().catch(() => null))
    if (!input) {
      return Response.json(
        {
          error: `screenId must be a screen id, expiresInHours null or 0–${MAX_HOURS}`,
        },
        { status: 400 },
      )
    }
    const shared = await shareScreen(input)
    if (!shared) {
      return Response.json({ error: 'No such screen' }, { status: 404 })
    }
    return Response.json({ data: shared }, { status: 201 })
  }

  if (pathname === '/api/shared-screens/qr' && req.method === 'PUT') {
    const input = parseQrInput(await req.json().catch(() => null))
    if (!input) {
      return Response.json(
        { error: 'screenId must be a screen id, shown a boolean' },
        { status: 400 },
      )
    }
    const url = await showShareQr(input.screenId, input.shown)
    if (url === undefined) {
      return Response.json(
        { error: 'The screen has no live link to show' },
        { status: 409 },
      )
    }
    return Response.json({ data: { screenId: input.screenId, url } })
  }

  const one = pathname.match(/^\/api\/shared-screens\/([\w-]+)$/)
  if (one?.[1] && req.method === 'DELETE') {
    if (!unshareScreen(one[1])) {
      return Response.json({ error: 'No such link' }, { status: 404 })
    }
    return Response.json({ data: { revoked: true } })
  }

  return null
}
