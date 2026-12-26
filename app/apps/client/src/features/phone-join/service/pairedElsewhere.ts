import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { getRemotePairing } from '~/features/remote-access/service/remotePairing'
import { getStoredApiUrl } from '~/service/api-url'
import { churchOfDevice } from './churchOfDevice'
import { joinedDevice } from './joinedDevice'

/**
 * Whether the phone is connected to another church than the invite's: one
 * it joined, or a computer paired by its code that answers in another room
 * (or on the church Wi-Fi, which names no room to tell them apart).
 */
export function pairedElsewhere(church: ChurchBinding): boolean {
  const apiUrl = getStoredApiUrl()
  if (apiUrl === null) return false
  const joined = churchOfDevice(joinedDevice(apiUrl))
  if (joined) return joined.churchId !== church.churchId
  const room = getRemotePairing()?.room
  return room === undefined || room !== church.pcSignalId
}
