import type { DeviceRecord } from './state/ChurchState'

type IsAdmin = (admin: NonNullable<DeviceRecord['admin']>) => boolean

/**
 * Whether a device may still call or read: not revoked, not past its
 * expiry, and, when a super admin opened it, its account still allowed.
 */
export function deviceStands(device: DeviceRecord, isAdmin: IsAdmin): boolean {
  if (device.revokedAt !== null) return false
  if (device.expiresAt != null && device.expiresAt <= Date.now() / 1000) return false
  return !device.admin || isAdmin(device.admin)
}
