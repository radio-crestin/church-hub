import { clearStoredUserToken } from '~/service/api-url'
import { forgetGuestChoice } from './phoneMode'

/**
 * Back to the phone's first screen. The demo goes with its page; what a
 * guest kept stays on the phone for the next time it is used without an
 * account (its server signs it in again then).
 */
export function leavePhoneMode(): void {
  forgetGuestChoice()
  clearStoredUserToken()
  window.location.replace(import.meta.env.BASE_URL)
}
