import { startDemo } from '~/features/demo/service/startDemo'
import { startGuest } from '~/features/public-app/service/startWebApp'
import { appStartAllowed } from '~/features/startup/appStartGate'
import { keepFirstScreenLook } from './keepFirstScreenLook'
import type { PhoneMode } from './phoneMode'

/**
 * Starts the phone app's own server in this webview, the web app's guest
 * or demo server, with the app's API on it; true once the app may show. A
 * start that failed says so on the loading page, with "Try again": the
 * demo's resolves false, a guest's never.
 */
export async function startPhoneServer(mode: PhoneMode): Promise<boolean> {
  if (mode === 'demo') return startDemo()
  await startGuest()
  // The guest's start holds the app until its server answers: for good
  // when it failed.
  await appStartAllowed()
  await keepFirstScreenLook()
  return true
}
