import { isServiceUnreachable } from '../service/backend'
import { getCloudIdentity } from '../service/sync/cloud/cloudIdentityStore'
import {
  deviceLoginRetryAfter,
  recordDeviceLoginFailure,
} from '../service/sync/cloud/deviceLoginLimiter'
import { openDeviceSession } from '../service/sync/cloud/deviceSessions'
import { identifyCloudDevice } from '../service/sync/cloud/identifyCloudDevice'
import { OFFLINE_GRACE_MS } from '../service/sync/cloud/offlineGrace'
import {
  type VerifiedDevice,
  verifiedDeviceWithin,
} from '../service/sync/cloud/verifiedDevices'
import { getUserById } from '../service/users'
import { ALL_PERMISSIONS } from '../service/users/types'
import { authLogger } from '../utils/fileLogger'
import { getRequestPeer } from '../utils/request-peer'
import { toErrorMessage } from '../utils/toErrorMessage'

/**
 * POST /api/auth/device-login { token } → { data: user, token, church }
 * A phone that joined the church with a link (T-168) and reaches this
 * server over WebRTC (T-174) signs in with its cloud device token: the sync
 * service says whose it is, and the phone gets a session of that device,
 * sent back as `X-User-Auth` (a tunnel carries no cookies). The session
 * ends when the device is revoked (deviceSessions). While the service
 * doesn't answer, a token it confirmed lately still signs in
 * (verifiedDevices), its session counting from that confirmation; any
 * other answers 503 service_unreachable. A revoked token, an
 * unknown user or an inactive one is refused; five refusals a minute from
 * one address answer 429.
 */
export async function handleDeviceLogin(req: Request): Promise<Response> {
  const peer = getRequestPeer(req) ?? 'unknown'
  const retryAfter = deviceLoginRetryAfter(peer)
  if (retryAfter > 0) {
    authLogger.warn('Device login throttled', { peer, retryAfter })
    return Response.json(
      { error: 'Too many failed device logins' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    )
  }
  const body = (await req.json().catch(() => null)) as {
    token?: unknown
  } | null
  if (typeof body?.token !== 'string' || !body.token) {
    return Response.json({ error: 'Missing token' }, { status: 400 })
  }
  let device: VerifiedDevice | null
  try {
    const owner = await identifyCloudDevice(body.token)
    device = owner && { ...owner, verifiedAt: Date.now() }
  } catch (error) {
    // Through an outage, a device the service confirmed lately still signs in.
    device = isServiceUnreachable(error)
      ? verifiedDeviceWithin(body.token, OFFLINE_GRACE_MS)
      : null
    if (!device) {
      authLogger.warn('Device login: sync service unreachable', {
        error: toErrorMessage(error),
      })
      return Response.json({ error: 'service_unreachable' }, { status: 503 })
    }
  }
  const user = device ? getUserById(device.userId) : null
  if (!device || !user?.isActive) {
    recordDeviceLoginFailure(peer)
    authLogger.warn('Device login refused', { peer, userId: device?.userId })
    return Response.json({ error: 'Invalid device token' }, { status: 401 })
  }
  authLogger.info('Device login', {
    userId: user.id,
    userName: user.name,
    deviceId: device.deviceId,
  })
  const identity = await getCloudIdentity()
  return Response.json({
    data: {
      id: user.id,
      name: user.name,
      isApp: user.isSuperAdmin,
      permissions: user.isSuperAdmin ? ALL_PERMISSIONS : user.permissions,
    },
    token: openDeviceSession(device, body.token),
    // So the phone can open the church from the cloud with this computer off.
    church: identity && {
      id: identity.churchId,
      serviceUrl: identity.serviceUrl,
    },
  })
}
