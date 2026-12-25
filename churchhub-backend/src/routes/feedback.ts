import { type Context, Hono } from 'hono'
import { readBackupSettings } from '../backup/backupSettings'
import { handleBackupError } from '../backup/handleBackupError'
import { createBackupBucket } from '../backup/storage/createBackupBucket'
import { FEEDBACK_BODY_MAX_BYTES } from '../feedback/constants'
import { parseFeedback } from '../feedback/parseFeedback'
import { storeFeedback } from '../feedback/storeFeedback'
import { readJsonBody } from '../sync/readJsonBody'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

type FeedbackContext = Context<{ Bindings: Bindings }>

const feedback = new Hono<{ Bindings: Bindings }>()
feedback.onError(handleBackupError)

/** A short burst limit and a daily one per address: anyone can call this. */
async function refuseOverLimit(c: FeedbackContext) {
  const key = `feedback:${clientIp(c)}`
  for (const limiter of [c.env.FEEDBACK_RATE_LIMITER, c.env.FEEDBACK_DAILY_RATE_LIMITER]) {
    if (!limiter) {
      throw new SyncError(503, 'not_configured', 'Feedback needs a rate limiter')
    }
    if (!(await limiter.limit({ key })).success) {
      throw new SyncError(429, 'rate_limited', 'Too many requests')
    }
  }
}

/**
 * POST /feedback: what a person sent with the app's Feedback button (a
 * message, a marked-up picture of the page, or both). Kept in the private
 * backup bucket, read only in the admin panel (adminFeedbackRoutes); it is
 * never published nor sent on, and nothing here answers with it.
 */
feedback.post('/feedback', async (c) => {
  await refuseOverLimit(c)
  const { bucket } = readBackupSettings(c.env)
  const submission = parseFeedback(await readJsonBody(c, FEEDBACK_BODY_MAX_BYTES))
  await storeFeedback(createBackupBucket(bucket), submission)
  return c.json({ received: true }, 201)
})

export default feedback
