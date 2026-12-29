import type { Tunnel } from '~/features/remote-access'
import { setLoadingError } from '~/features/startup/loadingScreen'
import { startupText } from '~/features/startup/startupText'
import { setStoredUserToken } from '~/service/api-url'
import { askThrough } from './askThrough'

/** Where the computer's door sends a sign-in link (`/api/auth/user/<token>`). */
const LINK_PAGE = /^\/open-link\/([^/]+)\/?$/

/** The token of the sign-in link this page was opened with, or null. */
export function signInLinkToken(): string | null {
  const token = LINK_PAGE.exec(window.location.pathname)?.[1]
  return token ? decodeURIComponent(token) : null
}

/** Waits for the one button of the loading page. */
const asked = (title: string, hint: string, label: string) =>
  new Promise<void>((resolve) =>
    setLoadingError(title, hint, { label, onClick: resolve }, undefined, false),
  )

/**
 * A sign-in link opened on the church network: asks first, since the browser
 * doesn't say whether the person or another site opened it, then signs in
 * inside the direct link and goes to the app. False when the link no longer
 * works: the page says so.
 */
export async function openSignInLink(
  tunnel: Tunnel,
  token: string,
): Promise<boolean> {
  const path = '/api/auth/link-sign-in'
  const owner = await askThrough<{ name: string }>(tunnel, path, { token })
  if (!owner) {
    void asked(
      startupText('signInLinkOver'),
      startupText('signInLinkOverHint'),
      startupText('retry'),
    ).then(() => window.location.reload())
    return false
  }
  await asked(
    startupText('signInAs', { name: owner.name }),
    startupText('signInAsHint'),
    startupText('signIn'),
  )
  const signIn = await askThrough<{ token: string }>(tunnel, path, {
    token,
    confirmed: true,
  })
  if (!signIn) return openSignInLink(tunnel, token)
  setStoredUserToken(signIn.token)
  // The token leaves the address before the app reads or logs it.
  window.history.replaceState(null, '', '/')
  return true
}
