import { type Context, Hono } from 'hono'
import { readBackupSettings } from '../backup/backupSettings'
import { createBackupBucket } from '../backup/storage/createBackupBucket'
import { FEEDBACK_ID, messageKey, pictureKey } from '../feedback/feedbackKeys'
import { listFeedback } from '../feedback/listFeedback'
import { SyncError } from '../sync/SyncError'
import type { AdminEnv } from './AdminEnv'

const bucketOf = (c: Context<AdminEnv>) => createBackupBucket(readBackupSettings(c.env).bucket)

/** The feedback id in the path; 400 for anything else, so no other object can be named. */
function feedbackId(c: Context<AdminEnv>): string {
  const id = c.req.param('id') ?? ''
  if (!FEEDBACK_ID.test(id)) throw new SyncError(400, 'invalid_request', 'Invalid feedback id')
  return id
}

/**
 * What people sent with the app's Feedback button, in the admin panel.
 * Mounted by adminApp under /admin/api/feedback, behind its session, CSRF
 * and audit middleware.
 */
const adminFeedback = new Hono<AdminEnv>()

/** GET /admin/api/feedback?page: the messages, newest first. */
adminFeedback.get('/', async (c) => {
  const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1)
  return c.json(await listFeedback(bucketOf(c), page))
})

/** GET /admin/api/feedback/:id/picture: its picture, as a data URL. */
adminFeedback.get('/:id/picture', async (c) => {
  const found = await bucketOf(c).get(pictureKey(feedbackId(c)))
  if (!found) throw new SyncError(404, 'not_found', 'No such picture')
  return c.json(JSON.parse(found.text) as { picture: string })
})

/** DELETE /admin/api/feedback/:id: the message and its picture. */
adminFeedback.delete('/:id', async (c) => {
  const id = feedbackId(c)
  const bucket = bucketOf(c)
  if ((await bucket.size(messageKey(id))) === null) {
    throw new SyncError(404, 'not_found', 'No such feedback')
  }
  // The message last: until its picture is gone it stays listed, to be deleted again.
  await bucket.delete(pictureKey(id))
  await bucket.delete(messageKey(id))
  c.set('audit', { before: { feedback: id }, after: { deleted: true } })
  return c.json({ deleted: true })
})

export default adminFeedback
