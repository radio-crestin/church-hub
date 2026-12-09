import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { createLogger } from '~/utils/logger'
import { requestChurchMenu } from './churchMenuRequest'
import { openSignedInChurch } from './openSignedInChurch'
import { keepWebSignIn, resumeWebSignIn } from './webSession'
import { readSignInReturn, startWebSignIn } from './webSignIn'

const logger = createLogger('public-app')
/** Where the app starts after a sign-in: placeApp moves it under the church's address. */
const APP_PATH = `${import.meta.env.BASE_URL}present`

/** Signed in: the church it should open, else the app with its church menu open. */
async function openAfterSignIn(slug: string | null): Promise<boolean> {
  if (await openSignedInChurch(slug)) return true
  requestChurchMenu('open')
  return false
}

/** Google's answer: the sign-in kept (an HttpOnly cookie), then the church or the menu. */
async function keepAnswer(
  answer: NonNullable<ReturnType<typeof readSignInReturn>>,
): Promise<boolean> {
  if (answer.kind === 'failed') {
    logger.warn(`The web sign-in failed: ${answer.error}`)
    requestChurchMenu('failed')
    return false
  }
  updateLoadingMessage(startupText('signingIn'))
  await keepWebSignIn(answer.ticket)
  return openAfterSignIn(answer.slug)
}

/** An old church page's sign-in (`?church=<slug>`): kept already, else Google. */
async function signInForChurch(slug: string): Promise<boolean> {
  if (!(await resumeWebSignIn())) {
    startWebSignIn(slug)
    return true
  }
  return openAfterSignIn(slug)
}

/**
 * What SIGN_IN_RETURN_PATH (`/login`) does, drawing nothing: with Google's
 * answer, keeps the sign-in and opens the church it should (true: the
 * browser goes there), else asks the app to start with its church menu
 * open (false). An old link opens the menu (`?add=1`: on joining or
 * starting a church; `?church=<slug>`: that church's sign-in). The address
 * becomes the app's, without the answer, before anything else.
 */
export async function finishSignIn(): Promise<boolean> {
  const answer = readSignInReturn()
  const query = new URLSearchParams(window.location.search)
  window.history.replaceState(null, '', APP_PATH)
  const slug = query.get('church')
  try {
    if (answer) return await keepAnswer(answer)
    if (slug) return await signInForChurch(slug)
  } catch (error) {
    logger.warn('Finishing the web sign-in failed', error)
    requestChurchMenu('failed')
    return false
  }
  requestChurchMenu(query.has('add') ? 'add' : 'open')
  return false
}
