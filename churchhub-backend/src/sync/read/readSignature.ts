import { hashToken } from '../hashToken'

/**
 * The secret part of a device's read address: its church and device, signed
 * with SYNC_SECRET, so the service keeps nothing more and only it can make one.
 */
export const readSignature = (secret: string, churchId: string, deviceId: string) =>
  hashToken(`device-read:${churchId}:${deviceId}`, secret)
