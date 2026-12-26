import { handleCloudSyncOwnerRoutes } from './cloud-sync-owner'
import { serviceUnreachable } from './serviceUnreachable'
import { saveInBackground } from '../db/writeTurns'
import { mayActAs } from '../middleware/mayActAs'
import type { CheckAdmin } from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { isServiceUnreachable } from '../service/backend'
import { rotateChatKey } from '../service/chat-keys'
import {
  addCloudDevice,
  connectCloudSync,
  disconnectCloudSync,
  getThisCloudDevice,
  listCloudDevices,
  revokeCloudDevice,
  signOutOfChurchHubCloud,
} from '../service/sync'
import { getCloudConnection } from '../service/sync/cloud/getCloudConnection'
import { getSyncServiceUrl } from '../service/sync/cloud/getSyncServiceUrl'
import {
  getOwnerSession,
  isOwnerSessionCaller,
} from '../service/sync/cloud/ownerSession'
import type { Permission } from '../service/users/types'
import { createLogger } from '../utils/logger'
import { toErrorMessage } from '../utils/toErrorMessage'

const logger = createLogger('sync')

const DEVICE_PATH = /^\/api\/sync\/cloud\/devices\/([A-Za-z0-9_-]{1,64})$/

function failure(error: unknown): Response {
  if (isServiceUnreachable(error)) return serviceUnreachable(error)
  const message = toErrorMessage(error)
  const status =
    message === 'already_connected' ||
    message === 'not_connected' ||
    message === 'server_in_use'
      ? 409
      : 502
  if (status === 502) logger.error(`Cloud sync request failed: ${message}`)
  return Response.json({ error: message }, { status })
}

/**
 * Cloud sync (T-171): this server's church on the sync service.
 * POST   /api/sync/cloud                     { serviceUrl? } → { churchId, readUrl } (users.edit; from elsewhere only once someone signed in here)
 * DELETE /api/sync/cloud                     → disconnected (localhost)
 * POST   /api/sync/cloud/sign-out            sign out of Church Hub Cloud: backup, owner, owned sync (localhost)
 * GET    /api/sync/cloud/connection          → { connected, signedIn, canConnect }, for making a link (users.view)
 * GET    /api/sync/cloud/device              → this server's own device (any signed-in user)
 * GET    /api/sync/cloud/devices             → the church's devices (users.edit)
 * POST   /api/sync/cloud/devices             { userId, name } → device token and join link (users.edit; only as a user mayActAs allows)
 * DELETE /api/sync/cloud/devices/:deviceId   → revoked, new read path (users.edit)
 */
export async function handleCloudSyncRoutes(
  req: Request,
  url: URL,
  localhostGuard: () => Response | null,
  checkPermission: (permission: Permission) => Response | null,
  checkAdmin: CheckAdmin,
  context: RequestContext | null = null,
): Promise<Response | null> {
  // The church's read path opens its whole library, so only this computer
  // hears it: a device has an address of its own, with its user's rights.
  const withoutPath = <T extends { readUrl: string }>(church: T) =>
    localhostGuard() === null ? church : { ...church, readUrl: undefined }

  if (
    url.pathname.startsWith('/api/sync/cloud/owner/') ||
    url.pathname === '/api/sync/cloud/keep' ||
    url.pathname === '/api/sync/cloud/profile'
  ) {
    // The sign-in's return arrives in a browser with no session, bound to
    // the nonce of a sign-in this PC started.
    const isReturn =
      url.pathname === '/api/sync/cloud/owner/callback' && req.method === 'GET'
    return (
      localhostGuard() ??
      (isReturn ? null : checkPermission('users.edit')) ??
      // Signing in to cloud backup along the way picks the account the
      // database goes to: a super admin's call, as on its own route.
      handleCloudSyncOwnerRoutes(req, url, {
        isAdmin: checkAdmin() === null,
        context,
      })
    )
  }

  if (url.pathname === '/api/sync/cloud' && req.method === 'POST') {
    // From a phone too, once someone signed in on this computer: making a
    // link there connects the church, as it does here (CH-386).
    const denied = checkPermission('users.edit')
    if (denied) return denied
    const notHere = localhostGuard()
    if (notHere && !(await getCloudConnection()).signedIn) return notHere
    const body = (await req.json().catch(() => ({}))) as {
      serviceUrl?: unknown
    }
    if (body.serviceUrl !== undefined && typeof body.serviceUrl !== 'string') {
      return Response.json(
        { error: 'serviceUrl must be a URL' },
        { status: 400 },
      )
    }
    // Only this computer picks another service to send the library to.
    if (notHere && body.serviceUrl) return notHere
    try {
      // The first upload starts at once, in the background. Whoever signed
      // in here with Google already owns the church with no second sign-in;
      // their ticket acts on this computer only, as on the owner's routes.
      const serviceUrl = body.serviceUrl || getSyncServiceUrl()
      const owner =
        !notHere && isOwnerSessionCaller(context) ? getOwnerSession() : null
      const church = await connectCloudSync(
        serviceUrl,
        owner?.serviceUrl === serviceUrl ? owner.ticket : undefined,
      )
      return Response.json({ data: withoutPath(church) })
    } catch (error) {
      return failure(error)
    }
  }

  if (url.pathname === '/api/sync/cloud/connection' && req.method === 'GET') {
    const denied = checkPermission('users.view')
    if (denied) return denied
    const connection = await getCloudConnection()
    const canConnect =
      checkPermission('users.edit') === null &&
      (connection.signedIn || localhostGuard() === null)
    return Response.json({ data: { ...connection, canConnect } })
  }

  if (url.pathname === '/api/sync/cloud' && req.method === 'DELETE') {
    const denied = localhostGuard() ?? checkPermission('users.edit')
    if (denied) return denied
    await disconnectCloudSync()
    return Response.json({ data: { connected: false } })
  }

  if (url.pathname === '/api/sync/cloud/sign-out' && req.method === 'POST') {
    const denied =
      localhostGuard() ??
      checkPermission('users.edit') ??
      checkPermission('settings.edit')
    if (denied) return denied
    try {
      return Response.json({ data: await signOutOfChurchHubCloud() })
    } catch (error) {
      return failure(error)
    }
  }

  if (url.pathname === '/api/sync/cloud/device' && req.method === 'GET') {
    try {
      return Response.json({ data: await getThisCloudDevice() })
    } catch (error) {
      return failure(error)
    }
  }

  if (url.pathname === '/api/sync/cloud/devices' && req.method === 'GET') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    try {
      return Response.json({ data: await listCloudDevices() })
    } catch (error) {
      return failure(error)
    }
  }

  if (url.pathname === '/api/sync/cloud/devices' && req.method === 'POST') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    const body = (await req.json().catch(() => ({}))) as {
      userId?: unknown
      name?: unknown
    }
    if (!Number.isInteger(body.userId) || typeof body.name !== 'string') {
      return Response.json(
        { error: 'userId and name are required' },
        { status: 400 },
      )
    }
    if (!mayActAs(context, body.userId as number)) {
      return Response.json(
        { error: 'The user holds permissions you lack', code: 'not_allowed' },
        { status: 403 },
      )
    }
    try {
      const device = await addCloudDevice({
        userId: body.userId as number,
        name: body.name.slice(0, 200),
      })
      return Response.json({ data: withoutPath(device) }, { status: 201 })
    } catch (error) {
      return failure(error)
    }
  }

  const deviceMatch = url.pathname.match(DEVICE_PATH)
  if (deviceMatch?.[1] && req.method === 'DELETE') {
    const denied = checkPermission('users.edit')
    if (denied) return denied
    try {
      const revoked = await revokeCloudDevice(deviceMatch[1])
      // The chat key gets a new generation the device never receives
      await saveInBackground(rotateChatKey)
      return Response.json({ data: withoutPath(revoked) })
    } catch (error) {
      return failure(error)
    }
  }

  return null
}
