import { Hono } from 'hono'
import { accountsOf } from '../accounts/accountsOf'
import { finishSignIn } from '../accounts/finishSignIn'
import { asGoogleCallback, GOOGLE_CALLBACK_PATH } from '../accounts/googleCallback'
import { showCodePage } from '../accounts/showCodePage'
import { startSignIn } from '../accounts/startSignIn'
import { handleSyncError } from '../sync/handleSyncError'
import type { Bindings } from '../types'

/**
 * Signing in, through better-auth (Node only): its own routes under
 * /accounts (the providers' callbacks, the email codes), and our start and
 * finish around it, which every sign-in goes through: start seals the
 * client's flow and hands the person to Google, Apple or the email code
 * page; finish answers the client.
 */
const signIn = new Hono<{ Bindings: Bindings }>()
signIn.onError(handleSyncError)

/** /accounts/*: better-auth (Google's and Apple's callbacks, its error page). */
signIn.all('/accounts/*', (c) => accountsOf(c.env, c.req.url).handle(c.req.raw))

/** GET /sync/owner/callback: Google's answer at its registered address, to better-auth's callback. */
signIn.get(GOOGLE_CALLBACK_PATH, (c) => accountsOf(c.env, c.req.url).handle(asGoogleCallback(c.req.raw)))

/** GET /sync/auth/start?flow: a sealed sign-in (a deletion's confirmation), to its provider. */
signIn.get('/sync/auth/start', (c) => startSignIn(c.env, c.req.url, c.req.query('flow')))

/** GET /sync/auth/email?flow: the page an email sign-in asks for, then takes, its code on. */
signIn.get('/sync/auth/email', (c) => showCodePage(c.env, c.req.query('flow')))

/**
 * GET /sync/auth/finish?flow[&error]: where better-auth comes back; to the
 * client's page (a deletion's confirming sign-in signed out first).
 */
signIn.get('/sync/auth/finish', async (c) => {
  const { url, endSession } = await finishSignIn(c.env, c.req.raw, {
    flow: c.req.query('flow'),
    error: c.req.query('error'),
  })
  if (endSession) {
    const cleared = await accountsOf(c.env, c.req.url).signOut(c.req.raw)
    for (const cookie of cleared.getSetCookie()) c.header('Set-Cookie', cookie, { append: true })
  }
  return c.redirect(url)
})

export default signIn
