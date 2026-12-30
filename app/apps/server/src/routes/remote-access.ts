import { describeDirectLink } from '../service/direct-link'
import {
  applyRemoteAccess,
  getRemoteAccessSettings,
  resetRemoteAccessSecret,
  setRemoteAccessEnabled,
} from '../service/remote-access'
import { getSignalingBaseUrl } from '../service/signaling/signalingBaseUrl'
import { getPublicAppUrl } from '../service/sync/cloud/getPublicAppUrl'
import type { Permission } from '../service/users/types'

/**
 * Remote access (Settings > Phones): whether paired phones reach this
 * computer from anywhere over WebRTC, and the room secret in their QR code.
 * GET    /api/remote-access        → { enabled, chosen, secret, relay, publicAppUrl, link } (users.view)
 * PUT    /api/remote-access        { enabled } → settings   (users.edit)
 * POST   /api/remote-access/reset  → settings with a new secret (users.edit)
 */
export async function handleRemoteAccessRoutes(
  req: Request,
  url: URL,
  checkPermission: (permission: Permission) => Response | null,
): Promise<Response | null> {
  if (url.pathname === '/api/remote-access' && req.method === 'GET') {
    return checkPermission('users.view') ?? settingsResponse()
  }

  if (url.pathname === '/api/remote-access' && req.method === 'PUT') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    const body = (await req.json().catch(() => null)) as {
      enabled?: unknown
    } | null
    if (typeof body?.enabled !== 'boolean') {
      return Response.json(
        { error: 'enabled must be true or false' },
        { status: 400 },
      )
    }
    setRemoteAccessEnabled(body.enabled)
    await applyRemoteAccess()
    return settingsResponse()
  }

  if (url.pathname === '/api/remote-access/reset' && req.method === 'POST') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    resetRemoteAccessSecret()
    await applyRemoteAccess()
    return settingsResponse()
  }

  return null
}

/** The settings, and all a phone's code says: the hub's page, the relay, the direct link. */
async function settingsResponse() {
  const { enabled, chosen, secret } = getRemoteAccessSettings()
  return Response.json({
    data: {
      enabled,
      chosen,
      secret,
      relay: getSignalingBaseUrl(),
      publicAppUrl: getPublicAppUrl(),
      link: await describeDirectLink(),
    },
  })
}
