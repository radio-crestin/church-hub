import { SyncError } from './SyncError'
import type { SyncCaller } from './types'

/**
 * 403 admin_device for a device a Church Hub super admin opened, on what
 * would give access that outlives it (moving the read path, a user's web
 * sign-in email): an admin's reach ends with their device.
 */
export function refuseAdminDevice(caller: SyncCaller, message: string): void {
  if (caller.admin) throw new SyncError(403, 'admin_device', message)
}
