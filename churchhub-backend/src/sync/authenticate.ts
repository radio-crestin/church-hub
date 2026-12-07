import { hashToken } from './hashToken'
import type { DeviceRecord, SyncStore } from './state/ChurchState'
import type { ChurchVersion } from './state/readChurch'
import { SyncError } from './SyncError'
import type { SyncCaller } from './types'

/**
 * Finds the device behind a `Bearer` token in the church's state. A revoked
 * device, another church's token, an unknown church or no token at all are
 * refused alike (401). The church server (the PC) has no user of its own:
 * each change it sends names its author (checkChanges). A device past its
 * expiry, or a super admin's whose account `isAdmin` no longer allows (none
 * does unless the caller says so: adminDeviceCheck), is refused too.
 */
export async function authenticate(
  store: SyncStore,
  church: ChurchVersion | null,
  authorization: string | undefined,
  isAdmin: (admin: NonNullable<DeviceRecord['admin']>) => boolean = () => false
): Promise<SyncCaller> {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token) throw new SyncError(401, 'unauthorized', 'Missing token')
  const tokenHash = await hashToken(token, store.secret)
  const device = church?.state.devices.find(
    (candidate) =>
      candidate.tokenHash === tokenHash && candidate.revokedAt === null
  )
  if (!church || !device) {
    throw new SyncError(401, 'unauthorized', 'Invalid token')
  }
  const expired = device.expiresAt != null && device.expiresAt <= Date.now() / 1000
  if (expired || (device.admin && !isAdmin(device.admin))) {
    throw new SyncError(401, 'unauthorized', 'This token has expired')
  }

  return {
    churchId: church.state.id,
    deviceId: device.id,
    isServer: device.isServer,
    userId: device.isServer ? null : device.userId,
    admin:
      device.admin && device.expiresAt != null
        ? { account: device.admin, expiresAt: device.expiresAt }
        : null,
  }
}
