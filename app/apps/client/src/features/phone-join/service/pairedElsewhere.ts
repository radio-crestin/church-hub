import { getRemotePairing } from '~/features/remote-access/service/remotePairing'
import { getStoredApiUrl } from '~/service/api-url'

/**
 * Whether the phone is connected to a church computer other than the one
 * answering in `room`: paired with another, or by its code on the church
 * Wi-Fi, which names no room to tell them apart.
 */
export function pairedElsewhere(room: string): boolean {
  return getStoredApiUrl() !== null && getRemotePairing()?.room !== room
}
