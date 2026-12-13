import type { Bindings } from '../types'

/** Where Google answers a sign-in, as registered on the OAuth client before better-auth. */
export const GOOGLE_CALLBACK_PATH = '/sync/owner/callback'
export const ADMIN_CALLBACK_PATH = '/admin/callback'

/**
 * The redirect URI Google is sent back to from `base`: the one registered
 * for it (OWNER_REDIRECT_URI on a public base, ADMIN_REDIRECT_URI on the
 * admin listener's address), else `<base>/sync/owner/callback`, so no new
 * URI needs registering.
 */
export function googleRedirectUri(env: Bindings, base: string): string {
  const registered = [env.OWNER_REDIRECT_URI, env.ADMIN_REDIRECT_URI].find((uri) => uri?.startsWith(`${base}/`))
  return registered ?? `${base}${GOOGLE_CALLBACK_PATH}`
}

/** Google's answer at a registered address, as better-auth's own callback route takes it. */
export function asGoogleCallback(request: Request): Request {
  const url = new URL(request.url)
  url.pathname = url.pathname.replace(/\/(sync\/owner|admin)\/callback$/, '/accounts/callback/google')
  return new Request(url, request)
}
