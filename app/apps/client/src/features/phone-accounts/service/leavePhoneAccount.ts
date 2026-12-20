import { forgetComputer } from '~/service/api-url'
import { currentPhoneAccount } from './currentPhoneAccount'
import { rememberPhoneAccount } from './rememberPhoneAccount'
import { type StartScreenView, startOnStartScreen } from './startOnStartScreen'

/**
 * Stops connecting (Cancel, or adding another account): the phone goes
 * back to its start screen, its account remembered there to open again.
 */
export function leavePhoneAccount(view: StartScreenView = 'start'): void {
  if (!currentPhoneAccount()) rememberPhoneAccount()
  forgetComputer()
  startOnStartScreen(view)
}
