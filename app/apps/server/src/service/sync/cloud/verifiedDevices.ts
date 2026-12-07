import { createHash } from 'node:crypto'

import { OFFLINE_GRACE_MS } from './offlineGrace'

/** A joined phone's device and its user here, as the service last said. */
interface VerifiedDevice {
  deviceId: string
  userId: number
  verifiedAt: number
}

/** By the device token's hash (memory only: the token itself isn't kept). */
const verified = new Map<string, VerifiedDevice>()

const keyOf = (deviceToken: string) =>
  createHash('sha256').update(deviceToken).digest('hex')

/** The sync service just confirmed this device token. */
export function rememberVerifiedDevice(
  deviceToken: string,
  owner: { deviceId: string; userId: number },
) {
  verified.set(keyOf(deviceToken), { ...owner, verifiedAt: Date.now() })
}

/** The service refused this token, or the device was revoked here. */
export function forgetVerifiedDevice(
  match: { deviceToken: string } | { deviceId: string },
) {
  if ('deviceToken' in match) {
    verified.delete(keyOf(match.deviceToken))
    return
  }
  for (const [key, device] of verified) {
    if (device.deviceId === match.deviceId) verified.delete(key)
  }
}

/**
 * The device behind a token the service confirmed within the offline grace,
 * for signing a phone in while the service doesn't answer; null otherwise.
 */
export function recallVerifiedDevice(
  deviceToken: string,
): { deviceId: string; userId: number } | null {
  const device = verified.get(keyOf(deviceToken))
  if (!device || Date.now() - device.verifiedAt > OFFLINE_GRACE_MS) return null
  return { deviceId: device.deviceId, userId: device.userId }
}
