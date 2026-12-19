import { dismissDataNotice, readDataNotice } from '../service/data-notice'

export const DATA_NOTICE_PATH = '/api/database/notice'

/**
 * The notice about what happened to this computer's data at startup (an
 * older version opened data a newer one saved).
 * GET    /api/database/notice → { data: notice | null }
 * DELETE /api/database/notice → dismisses it → { data: { dismissed: true } }
 * The caller checks this machine and an administrator first.
 */
export function handleDataNoticeRoutes(req: Request): Response | null {
  if (req.method === 'GET') return Response.json({ data: readDataNotice() })
  if (req.method === 'DELETE') {
    dismissDataNotice()
    return Response.json({ data: { dismissed: true } })
  }
  return null
}
