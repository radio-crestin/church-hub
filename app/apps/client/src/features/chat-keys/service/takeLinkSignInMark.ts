import { LINK_SIGN_IN_COOKIE } from '@church-hub/chat-crypto'

/**
 * Whether this page was just opened by a sign-in link its server accepted
 * (the cookie it sets beside the session), cleared as it is read: it
 * proves only the page it lands on.
 */
export function takeLinkSignInMark(): boolean {
  const marked = document.cookie
    .split(';')
    .some((cookie) => cookie.trim().startsWith(`${LINK_SIGN_IN_COOKIE}=`))
  if (marked) {
    document.cookie = `${LINK_SIGN_IN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
  }
  return marked
}
