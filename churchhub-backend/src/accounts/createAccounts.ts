import { betterAuth } from 'better-auth'
import { createSyncStore } from '../sync/state/createSyncStore'
import type { Bindings } from '../types'
import type { Accounts } from './Accounts'
import { accountsOptions } from './accountsOptions'
import { accountsSecret } from './accountsSecret'
import { googleRedirectUri } from './googleCallback'
import { atBase } from './atBase'
import { readAccountsSettings } from './readAccountsSettings'
import { toAccountSession } from './toAccountSession'

/** The redirect to `url`, carrying better-auth's cookies. */
function redirectWithCookies(url: string, headers: Headers): Response {
  const answer = new Headers({ Location: url })
  for (const cookie of headers.getSetCookie()) answer.append('Set-Cookie', cookie)
  return new Response(null, { status: 302, headers: answer })
}

/** better-auth for one public base (`https://hub.example.org/api`), at its /accounts routes. */
export function createAccounts(env: Bindings, base: string): Accounts {
  const settings = readAccountsSettings(env)
  const store = createSyncStore(env)
  const googleCallback = googleRedirectUri(env, base)
  const built = accountsSecret(env, store).then((secret) =>
    betterAuth(accountsOptions(settings, secret, store, base, googleCallback))
  )
  return {
    handle: async (request) => (await built).handler(atBase(request, base)),
    async startSocialSignIn(provider, callbackUrl) {
      const auth = await built
      const { headers, response } = await auth.api.signInSocial({
        body: { provider, callbackURL: callbackUrl, errorCallbackURL: callbackUrl, disableRedirect: true },
        headers: new Headers(),
        returnHeaders: true,
      })
      if (!response.url) throw new Error(`[accounts] no ${provider} sign-in address`)
      return redirectWithCookies(response.url, headers)
    },
    async readSession(request) {
      const auth = await built
      return toAccountSession(await auth.api.getSession({ headers: request.headers }))
    },
    async signOut(request) {
      const auth = await built
      const { headers } = await auth.api.signOut({ headers: request.headers, returnHeaders: true })
      return headers
    },
  }
}
