import { Hono } from 'hono'
import { setChatLogEnabled } from '../chat/setChatLogEnabled'
import { finishStorageRequest } from '../churchVideos/listStorageRequests'
import { readJsonBody } from '../sync/readJsonBody'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { AdminEnv } from './AdminEnv'

/**
 * What the admin panel changes on a church (mounted under
 * /admin/api/churches, behind its sign-in, CSRF check and audit).
 */
const adminChurches = new Hono<AdminEnv>()

/** PUT …/:churchId/chat-log { enabled }: turns the church's encrypted chat log on or off. */
adminChurches.put('/:churchId/chat-log', async (c) => {
  const churchId = c.req.param('churchId')
  const body = (await readJsonBody(c, 1024)) as { enabled?: unknown } | null
  if (typeof body?.enabled !== 'boolean') {
    throw new SyncError(400, 'invalid_request', 'enabled must be true or false')
  }
  const { before, after } = await setChatLogEnabled(createSyncStore(c.env), churchId, body.enabled)
  c.set('audit', { target: churchId, before: { chatLog: before }, after: { chatLog: after } })
  return c.json({ churchId, chatLog: after })
})

/** PUT …/:churchId/storage-request { done: true }: the church has its storage; its request leaves the list. */
adminChurches.put('/:churchId/storage-request', async (c) => {
  const churchId = c.req.param('churchId')
  const body = (await readJsonBody(c, 1024)) as { done?: unknown } | null
  if (body?.done !== true) throw new SyncError(400, 'invalid_request', 'done must be true')
  const { doneAt } = await finishStorageRequest(createSyncStore(c.env), churchId)
  c.set('audit', { target: churchId, before: { storageRequest: 'waiting' }, after: { storageRequest: 'done' } })
  return c.json({ churchId, doneAt })
})

export default adminChurches
