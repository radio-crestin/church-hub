import { startDemo } from '~/features/demo/service/startDemo'
import { startGuest } from '~/features/public-app/service/startWebApp'
import { keepFirstScreenLook } from './keepFirstScreenLook'
import { forgetGuestChoice, type PhoneMode } from './phoneMode'

/**
 * Starts the phone app's own server in this webview, the web app's guest
 * or demo server, with the app's API on it; true once the app may show.
 * False: it couldn't start, and the loading page says so, with "Try
 * again". A guest's choice is let go then, so that it opens the first
 * screen, not the same failure (the demo is never kept anyway).
 */
export async function startPhoneServer(mode: PhoneMode): Promise<boolean> {
  if (mode === 'demo') return startDemo()
  if (!(await startGuest())) {
    forgetGuestChoice()
    return false
  }
  await keepFirstScreenLook()
  return true
}
