import { createLogger } from '~/utils/logger'
import { openSignedInChurch } from './openSignedInChurch'
import { signInUrlOf } from './signInPaths'
import { resumeWebSignIn } from './webSession'
import { startWebSignIn } from './webSignIn'

const logger = createLogger('public-app')

/**
 * "Sign in" on a church's page: signed in already, the church opens when
 * the account is one of its users, else the app with its church menu;
 * signed out, Google first (then the same, finishSignIn).
 */
export async function signInFromChurchPage(slug: string): Promise<void> {
  if (!(await resumeWebSignIn())) return startWebSignIn({ slug })
  const opened = await openSignedInChurch(slug).catch((error) => {
    logger.warn('Opening the church after the sign-in failed', error)
    return false
  })
  if (!opened) window.location.assign(signInUrlOf(import.meta.env.BASE_URL))
}
