import { isAllowedAdmin } from '../../admin/adminAllowlist'
import type { AuditEntry } from '../../admin/auditLog'
import type { Bindings } from '../../types'
import { revokeDevice } from '../revokeDevice'
import type { SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'
import { listAdminDeviceMarkers, unmarkAdminDevice } from './adminDeviceIndex'

/**
 * Revokes every device a super admin opened that expired or whose account
 * left the allowlist: its token is already refused on use (authenticate);
 * revoking also moves the church's read path, which the device knew. Each
 * revocation is audited. Returns how many were revoked.
 */
export async function sweepAdminDevices(
  env: Bindings,
  store: SyncStore,
  audit: (entry: AuditEntry) => Promise<void>,
  now = Math.floor(Date.now() / 1000)
): Promise<number> {
  let revoked = 0
  for (const marker of await listAdminDeviceMarkers(store)) {
    const allowed = isAllowedAdmin(env, { sub: marker.googleSub, email: marker.email })
    if (allowed && marker.expiresAt > now) continue
    try {
      const result = await revokeDevice(store, marker.churchId, marker.deviceId)
      if (result.revoked) revoked++
    } catch (error) {
      // The church is gone, or so is the device.
      if (!(error instanceof SyncError && error.status === 404)) throw error
    }
    await audit({
      at: Date.now(),
      admin: marker.email,
      action: 'revoke_admin_device',
      target: marker.churchId,
      status: 200,
      after: { deviceId: marker.deviceId, reason: allowed ? 'expired' : 'not_admin' },
    })
    await unmarkAdminDevice(store, marker.churchId, marker.deviceId)
  }
  return revoked
}
