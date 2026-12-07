import type { AppendAudit } from '../../admin/openAuditLog'
import { addDevice } from '../addDevice'
import { revokeDevice } from '../revokeDevice'
import type { ChurchState, SyncStore } from '../state/ChurchState'
import type { ChurchVersion } from '../state/readChurch'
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
 * admin opens outlives their session. The mark and the entry are written
 * side by side; the token is returned only once both are. `first`: as
 * addDevice's.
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
  },
  first?: ChurchVersion
): Promise<{ deviceId: string; token: string; state: ChurchState }> {
  const { account, expiresAt } = input.admin
  const added = await addDevice(
    store,
    churchId,
    { userId: input.userId, name: input.name, admin: { account, expiresAt } },
    first
  )
  const { deviceId } = added
  const recorded = await Promise.allSettled([
    markAdminDevice(store, { churchId, deviceId, ...account, expiresAt }),
    input.audit({
      at: Date.now(),
      admin: account.email,
      action: input.action,
      target: churchId,
      status: 201,
      after: { deviceId, deviceName: input.name, expiresAt, ...input.after },
    }),
  ])
  const failure = recorded.find((result) => result.status === 'rejected')
  if (failure) {
    // Unrecorded, the device doesn't stand.
    await revokeDevice(store, churchId, deviceId)
    await unmarkAdminDevice(store, churchId, deviceId)
    throw failure.reason
  }
  return added
}
