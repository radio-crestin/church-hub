import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { createLogger } from '~/utils/logger'
import { finishAccountDeletion } from './accountDeletion'
import { requestChurchMenu } from './churchMenuRequest'
import { isChurchSlug } from './churchPage'
import { openSignedInChurch } from './openSignedInChurch'
import { ACCOUNT_PATH } from './signInPaths'
import { signInWithOnlyProvider } from './signInWithOnlyProvider'
import { resumeWebSignIn } from './webSession'
import {
  readSignInReturn,
  type SignInReturn,
  type SignInStart,
} from './webSignIn'

const logger = createLogger('public-app')
/** Where the app starts after a sign-in: placeApp moves it under the church's address. */
const APP_PATH = `${import.meta.env.BASE_URL}present`

/**
 * Signed in: the account page when it was started there, else the church
 * it should open by itself (true: the browser goes there), else the app,
 * its church menu open (false), on joining or
 * starting a church when that is what it was for. Started for a page of a
 * church (`rest`): that page, or its address again, which says the
 * account has no access (openSharedAddress).
 */
async function carryOn({
  slug,
  add,
  rest,
  account,
}: SignInStart): Promise<boolean> {
  if (account) {
    window.location.replace(ACCOUNT_PATH)
    return true
  }
  if (isChurchSlug(slug) && rest) {
    if (await openSignedInChurch(slug, rest)) return true
    window.location.replace(`${import.meta.env.BASE_URL}${slug}${rest}`)
    return true
  }
  if (!add && (await openSignedInChurch(slug))) return true
  requestChurchMenu({ kind: add ? 'add' : 'open' })
  return false
}

/**
 * The provider's answer: the sign-in the backend kept in this browser (its
 * session cookie), then carried on; or the deletion it confirmed
 * (finishAccountDeletion).
 */
async function keepAnswer(answer: SignInReturn): Promise<boolean> {
  if (answer.kind === 'deleted' || answer.kind === 'deletionFailed') {
    return finishAccountDeletion(answer)
  }
  if (answer.kind === 'failed') {
    logger.warn(`The web sign-in failed: ${answer.error}`)
    requestChurchMenu({ kind: 'failed' })
    return false
  }
  updateLoadingMessage(startupText('signingIn'))
  if (!(await resumeWebSignIn())) throw new Error('not_signed_in')
  return carryOn(answer)
}

/**
 * Kept already: carried on at once. Signed out: to the backend's only
 * provider (true), else the app starts with its church menu offering them
 * (false), on joining or starting a church when that is what it was for.
 */
async function signInFor(start: SignInStart): Promise<boolean> {
  if (await resumeWebSignIn()) return carryOn(start)
  if (await signInWithOnlyProvider(start)) return true
  requestChurchMenu({ kind: start.add ? 'add' : 'open' })
  return false
}

/** Runs a step of the sign-in; a failure starts the app saying so in its church menu. */
async function orMenuSaysFailed(step: () => Promise<boolean>) {
  try {
    return await step()
  } catch (error) {
    logger.warn('Finishing the web sign-in failed', error)
    requestChurchMenu({ kind: 'failed' })
    return false
  }
}

/**
 * Asked to sign in (`?signin`, `?signin=add`): signed out, as signInFor;
 * signed in, the account's only church opens on a browser with none
 * (true), else the app starts with its church menu open, or on joining or
 * starting a church (false).
 */
export function signInAsked(add: boolean): Promise<boolean> {
  return orMenuSaysFailed(() => signInFor({ slug: null, add, rest: null }))
}

/**
 * What SIGN_IN_RETURN_PATH (`/login`) does, drawing nothing: with the
 * provider's answer, keeps the sign-in and opens the church it should (true: the
 * browser goes there), else asks the app to start with its church menu
 * open (false). An old link signs in as `?signin` does (`?add=1`: to join
 * or start a church; `?church=<slug>`: from that church's page). The
 * address becomes the app's, without the answer, before anything else.
 */
export function finishSignIn(): Promise<boolean> {
  const answer = readSignInReturn()
  const query = new URLSearchParams(window.location.search)
  window.history.replaceState(null, '', APP_PATH)
  if (answer) return orMenuSaysFailed(() => keepAnswer(answer))
  return orMenuSaysFailed(() =>
    signInFor({ slug: query.get('church'), add: query.has('add'), rest: null }),
  )
}
