import {
  applyPublicAccess,
  getPublicPageStatus,
  parsePublicAccess,
} from '../service/public-page'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('public-page')

/**
 * The church page: what anyone may see on it (`<web app>/<slug>`), chosen
 * in Settings › Users. Seeing it is seeing users; changing it is changing
 * what anyone may see, so it takes users.edit.
 * GET /api/public-page  → { access, pageUrl, connected, songCount, lastPublishedAt, lastError }
 * PUT /api/public-page  { songs: { categoryIds|null }|null, programIds } → the same
 */
export async function handlePublicPageRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  if (url.pathname !== '/api/public-page') return null

  if (req.method === 'GET') {
    return (
      checkPermission('users.view') ??
      Response.json({ data: await getPublicPageStatus() })
    )
  }

  if (req.method === 'PUT') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    const access = parsePublicAccess(await req.json().catch(() => null))
    try {
      await applyPublicAccess(access)
      return Response.json({ data: await getPublicPageStatus() })
    } catch (error) {
      const message = toErrorMessage(error)
      logger.error(`Saving the church page failed: ${message}`)
      return Response.json({ error: message }, { status: 502 })
    }
  }

  return null
}
