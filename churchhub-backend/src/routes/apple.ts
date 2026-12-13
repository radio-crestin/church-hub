import { Hono } from 'hono'
import { finishAppleSignIn } from '../sync/apple/finishAppleSignIn'
import { handleSyncError } from '../sync/handleSyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'

/** Sign in with Apple's side of the sign-in (started at /sync/owner/sign-in?provider=apple). */
const apple = new Hono<{ Bindings: Bindings }>()

apple.onError(handleSyncError)

const field = (value: unknown) => (typeof value === 'string' ? value : undefined)

/** POST /sync/apple/callback: Apple's form post, back to the client with a ticket. */
apple.post('/sync/apple/callback', async (c) => {
  const form = await c.req.parseBody()
  return c.redirect(
    await finishAppleSignIn(c.env, publicBaseUrl(c.env, c.req.url), {
      code: field(form.code),
      state: field(form.state),
      error: field(form.error),
    }),
    303
  )
})

export default apple
