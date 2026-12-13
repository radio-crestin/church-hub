import { SIGN_IN_PARAM } from './signInPaths'

/**
 * What the church menu does as the app shows: open (to sign in, or on the
 * churches), open on joining or starting a church, open saying the
 * sign-in failed or the account was deleted (and whether Apple confirmed
 * it ended the app's access), or ask to sign in to open a church's page
 * someone shared (`target`: its slug and the page under it).
 */
export type ChurchMenuRequest =
  | { kind: 'open' | 'add' | 'failed' }
  | { kind: 'deleted'; appleRevokeFailed: boolean }
  | {
      kind: 'signInFor'
      church: string
      target: { slug: string; rest: string }
    }

let pending: ChurchMenuRequest | null = null

/** Asks the church menu to open once the app shows. */
export function requestChurchMenu(request: ChurchMenuRequest): void {
  pending = request
}

/**
 * `?signin` in the address (`add`: `?signin=add`, to join or start a
 * church), null without it: taken off the address first, so a reload or a
 * shared link doesn't ask again (finishSignIn's signInAsked acts on it).
 */
export function takeSignInParam(): 'open' | 'add' | null {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(SIGN_IN_PARAM)) return null
  const asked = url.searchParams.get(SIGN_IN_PARAM) === 'add' ? 'add' : 'open'
  url.searchParams.delete(SIGN_IN_PARAM)
  window.history.replaceState(
    null,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  )
  return asked
}

/** The request the menu opens with, if any (read as it mounts). */
export const pendingChurchMenuRequest = () => pending

/** Done with: the menu opened. */
export function clearChurchMenuRequest(): void {
  pending = null
}
