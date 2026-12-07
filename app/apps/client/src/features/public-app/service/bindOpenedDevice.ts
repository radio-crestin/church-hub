import type { DeviceAccount } from '~/features/browser-server'
import type { ChurchBinding } from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { joinChurch } from './joinChurch'

/** The backend's answer when it opens a church for this browser (a device of its own). */
export interface OpenedDevice {
  churchId: string
  token: string
  readUrl: string
  deviceId: string
  /** Absent from a backend older than the web app. */
  userId?: string
  /** The user and its role; absent from an older backend. */
  account?: DeviceAccount | null
}

/**
 * Binds this browser to the church the backend just opened for it: the
 * answer already names the read path, the device and its user, so nothing
 * is asked again. A backend that doesn't name the user yet: joined as a
 * link would be.
 */
export async function bindOpenedDevice(
  device: OpenedDevice,
): Promise<ChurchBinding> {
  const link = {
    serviceUrl: CURRENT_BACKEND_URL,
    churchId: device.churchId,
    token: device.token,
    pcSignalId: null,
    relayUrl: CURRENT_BACKEND_URL,
  }
  if (!device.userId) return joinChurch(link)
  return {
    ...link,
    readUrl: device.readUrl,
    deviceId: device.deviceId,
    userId: device.userId,
    account: device.account ?? null,
    verifiedAt: Date.now(),
  }
}
