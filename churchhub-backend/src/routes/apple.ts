import { Hono } from 'hono'
import { appleSettings } from '../sync/apple/appleSettings'
import { finishAppleSignIn } from '../sync/apple/finishAppleSignIn'
import { handleAppleEvent } from '../sync/apple/handleAppleEvent'
import { readAppleNotification } from '../sync/apple/readAppleNotification'
import { handleSyncError } from '../sync/handleSyncError'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { publicBaseUrl } from '../utils/publicBaseUrl'

/** Sign in with Apple's side of the sign-in (started at /sync/owner/sign-in?provider=apple), and its notifications. */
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

/** A notification is a few hundred bytes. */
const NOTIFICATION_MAX_BYTES = 16 * 1024

/** POST /sync/apple/notifications: Apple's server-to-server events about an account. */
apple.post('/sync/apple/notifications', async (c) => {
  const settings = appleSettings(c.env, publicBaseUrl(c.env, c.req.url))
  const body = (await readJsonBody(c, NOTIFICATION_MAX_BYTES)) as { payload?: unknown } | null
  const event = await readAppleNotification(settings, body?.payload)
  if (!event) throw new SyncError(400, 'invalid_request', 'Invalid notification')
  await handleAppleEvent(createSyncStore(c.env), event)
  return c.json({ received: true })
})

export default apple
