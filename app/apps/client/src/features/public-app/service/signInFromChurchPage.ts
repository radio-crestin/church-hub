import { createLogger } from '~/utils/logger'
import { openSignedInChurch } from './openSignedInChurch'
import { signInUrlOf } from './signInPaths'
import { signInWithOnlyProvider } from './signInWithOnlyProvider'
import { resumeWebSignIn } from './webSession'

const logger = createLogger('public-app')
const BASE = import.meta.env.BASE_URL

/**
 * "Sign in" on a church's page: signed in already, the church opens when
 * the account is one of its users, else the app with its church menu.
 * Signed out: to the backend's only provider, else to the church's app,
 * whose church menu offers them for this church (openSharedAddress); then
 * the same (finishSignIn).
 */
export async function signInFromChurchPage(slug: string): Promise<void> {
  if (!(await resumeWebSignIn())) {
    if (!(await signInWithOnlyProvider({ slug }))) {
      window.location.assign(`${BASE}${slug}/present`)
    }
    return
  }
  const opened = await openSignedInChurch(slug).catch((error) => {
    logger.warn('Opening the church after the sign-in failed', error)
    return false
  })
  if (!opened) window.location.assign(signInUrlOf(BASE))
}
