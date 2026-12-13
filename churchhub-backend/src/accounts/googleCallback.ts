/**
 * Where Google answers a sign-in: the address registered on the OAuth
 * client since before better-auth (`<base>/sync/owner/callback`), handed on
 * to better-auth's own callback route.
 */
export const GOOGLE_CALLBACK_PATH = '/sync/owner/callback'

/** Google's answer at the registered address, as better-auth's callback route takes it. */
export function asGoogleCallback(request: Request): Request {
  const url = new URL(request.url)
  url.pathname = url.pathname.replace(/\/sync\/owner\/callback$/, '/accounts/callback/google')
  return new Request(url, request)
}
