import type { AppendAudit } from '../../admin/openAuditLog'
import { addDevice } from '../addDevice'
import { revokeDevice } from '../revokeDevice'
import type { SyncStore } from '../state/ChurchState'
import type { SyncCaller } from '../types'
import { markAdminDevice, unmarkAdminDevice } from './adminDeviceIndex'

type AdminBinding = NonNullable<SyncCaller['admin']>

/**
 * A device bound to a Church Hub super admin: refused once `expiresAt`
 * passes or the account leaves the allowlist (authenticate), marked for the
 * sweep (sweepAdminDevices) and written to the audit log as `action`. When
 * the mark or the entry can't be written, the device is revoked: an
 * admin's device never exists unrecorded. Every device made by an admin's
 * device is one too, with the same account and expiry, so nothing an
 * admin opens outlives their session.
 */
export async function addAdminDevice(
  store: SyncStore,
  churchId: string,
  input: {
    userId: string
    name: string
    admin: AdminBinding
    audit: AppendAudit
    action: string
    after?: Record<string, unknown>
  }
): Promise<{ deviceId: string; token: string }> {
  const { account, expiresAt } = input.admin
  const { deviceId, token } = await addDevice(store, churchId, {
    userId: input.userId,
    name: input.name,
    admin: { account, expiresAt },
  })
  try {
    await markAdminDevice(store, { churchId, deviceId, ...account, expiresAt })
    await input.audit({
      at: Date.now(),
      admin: account.email,
      action: input.action,
      target: churchId,
      status: 201,
      after: { deviceId, deviceName: input.name, expiresAt, ...input.after },
    })
  } catch (error) {
    // Unrecorded, the device doesn't stand.
    await revokeDevice(store, churchId, deviceId)
    await unmarkAdminDevice(store, churchId, deviceId)
    throw error
  }
  return { deviceId, token }
}
