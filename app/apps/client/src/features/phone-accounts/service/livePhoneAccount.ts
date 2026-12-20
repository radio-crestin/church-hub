import { joinedDevice } from '~/features/phone-join/service/joinedDevice'
import { getStoredComputer } from '~/service/api-url'
import type { LivePhoneAccount } from '../types'

/** The account the phone connects to now, or null on its start screen. */
export function livePhoneAccount(): LivePhoneAccount | null {
  const computer = getStoredComputer()
  if (!computer) return null
  return { ...computer, joined: joinedDevice(computer.apiUrl) }
}
