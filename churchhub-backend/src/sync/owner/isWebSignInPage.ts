/**
 * Whether a sign-in returns to the web app's sign-in page (`…/login`): the
 * only sign-in whose browser keeps its session, and the only return
 * address an admin ticket goes to. The church PC's own receiver, or any
 * other address, never is.
 */
export function isWebSignInPage(returnUrl: string | URL): boolean {
  return /\/login$/.test(new URL(returnUrl).pathname)
}
