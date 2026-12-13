import { Hono } from 'hono'
import { appleSettings } from '../sync/apple/appleSettings'
import { handleAppleEvent } from '../sync/apple/handleAppleEvent'
import { readAppleNotification } from '../sync/apple/readAppleNotification'
import { handleSyncError } from '../sync/handleSyncError'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/** Sign in with Apple's server-to-server notifications (better-auth runs the sign-in itself, at /accounts). */
const apple = new Hono<{ Bindings: Bindings }>()

apple.onError(handleSyncError)

/** A notification is a few hundred bytes. */
const NOTIFICATION_MAX_BYTES = 16 * 1024

/** POST /sync/apple/notifications: Apple's server-to-server events about an account. */
apple.post('/sync/apple/notifications', async (c) => {
  const settings = appleSettings(c.env)
  const body = (await readJsonBody(c, NOTIFICATION_MAX_BYTES)) as { payload?: unknown } | null
  const event = await readAppleNotification(settings, body?.payload)
  if (!event) throw new SyncError(400, 'invalid_request', 'Invalid notification')
  await handleAppleEvent(createSyncStore(c.env), event)
  return c.json({ received: true })
})

export default apple
