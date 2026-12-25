import {
  currentPhoneAccount,
  signOutPhoneAccount,
  startOnStartScreen,
} from '~/features/phone-accounts'
import {
  forgetRemovedChurch,
  noteChurchRemoved,
} from '~/features/public-app/service/churchBinding'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import { forgetComputer } from '~/service/api-url'

/**
 * The church took this phone's invite back, or removed its person: the
 * phone forgets the account and the church (its copy goes at the next
 * start), and its start screen says so.
 */
export function leaveRemovedChurch(): void {
  const church = pageChurch()
  if (church) forgetRemovedChurch(church.churchId)
  const account = currentPhoneAccount()
  if (account) signOutPhoneAccount(account)
  forgetComputer()
  noteChurchRemoved()
  startOnStartScreen()
}
