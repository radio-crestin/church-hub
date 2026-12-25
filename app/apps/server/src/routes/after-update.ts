import {
  AFTER_UPDATE_NOTICES,
  type AfterUpdateNotice,
  closeAfterUpdateNotice,
  isOnAir,
  readAfterUpdate,
} from '../service/after-update'

export const AFTER_UPDATE_PATH = '/api/after-update'

/**
 * What the app may say on the first start after an update.
 * GET    /api/after-update → { update: { fromVersion, toVersion, closed } | null, onAir }
 * DELETE /api/after-update/:notice → closes that notice until the next update
 * The caller checks this machine and an administrator first.
 */
export function handleAfterUpdateRoutes(
  req: Request,
  url: URL,
): Response | null {
  if (url.pathname === AFTER_UPDATE_PATH && req.method === 'GET') {
    return Response.json({
      data: { update: readAfterUpdate(), onAir: isOnAir() },
    })
  }
  if (req.method !== 'DELETE') return null
  const notice = url.pathname.slice(AFTER_UPDATE_PATH.length + 1)
  if (!AFTER_UPDATE_NOTICES.includes(notice as AfterUpdateNotice)) return null
  closeAfterUpdateNotice(notice as AfterUpdateNotice)
  return Response.json({ data: { closed: true } })
}
