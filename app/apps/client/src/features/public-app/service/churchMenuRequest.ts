import { SIGN_IN_PARAM } from './signInPaths'

/**
 * What the church menu does as the app shows: open (to sign in, or on the
 * churches), open on joining or starting a church, or open saying the
 * sign-in failed.
 */
export type ChurchMenuRequest = 'open' | 'add' | 'failed'

let pending: ChurchMenuRequest | null = null

/** Asks the church menu to open once the app shows. */
export function requestChurchMenu(request: ChurchMenuRequest): void {
  pending = request
}

/**
 * `?signin` in the address, as the menu's request: taken off the address
 * first, so a reload or a shared link doesn't open the menu again.
 */
export function takeSignInParam(): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(SIGN_IN_PARAM)) return
  const add = url.searchParams.get(SIGN_IN_PARAM) === 'add'
  requestChurchMenu(add ? 'add' : 'open')
  url.searchParams.delete(SIGN_IN_PARAM)
  window.history.replaceState(
    null,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  )
}

/** The request the menu opens with, if any (read as it mounts). */
export const pendingChurchMenuRequest = () => pending

/** Done with: the menu opened. */
export function clearChurchMenuRequest(): void {
  pending = null
}
