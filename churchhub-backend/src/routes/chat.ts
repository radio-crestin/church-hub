import { type Context, Hono } from 'hono'
import { appendChatMessage } from '../chat/appendChatMessage'
import { watchChat } from '../chat/chatNotices'
import { clearChatLog } from '../chat/clearChatLog'
import {
  CHAT_APPEND_MAX_BYTES,
  CHAT_MANAGE_PERMISSION,
  CHAT_USE_PERMISSION,
} from '../chat/constants'
import { listChatMessages } from '../chat/listChatMessages'
import { parseChatAppend } from '../chat/parseChatAppend'
import { readChatListQuery } from '../chat/readChatListQuery'
import { refuseOverChatLimit } from '../chat/refuseOverChatLimit'
import { handleSyncError } from '../sync/handleSyncError'
import { readCaller } from '../sync/readCaller'
import { readJsonBody } from '../sync/readJsonBody'
import { requirePermission } from '../sync/requirePermission'
import { readCachedChurch } from '../sync/state/churchCache'
import { createSyncStore } from '../sync/state/createSyncStore'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/**
 * The church's chat log (CH-245): the messages its devices seal with the
 * church's chat key, kept 90 days in the private states bucket, in the
 * order the backend gave them (seq). The backend never reads them. The
 * same device tokens as /sync, checked against the church state cached
 * for 15 s (readCachedChurch; a write here drops it at once). Off until a
 * super admin turns it on for the church (403 chat_not_enabled). Needs
 * the Node runtime (SHARED_SCREENS_HUB wakes the waiting list calls): on
 * the Worker it answers 503 not_available.
 */
const chat = new Hono<{ Bindings: Bindings }>()

type ChatContext = Context<{ Bindings: Bindings }>

chat.onError(handleSyncError)
chat.use('/chat/*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store')
})

/**
 * The hub, the store and the caller (as the token's church says now),
 * after the checks in the order their errors come: 503, 401, 429, then
 * 403 chat_not_enabled and 403 forbidden without `permission`.
 */
async function chatCaller(c: ChatContext, permission: string, { limited = true } = {}) {
  const hub = c.env.SHARED_SCREENS_HUB
  if (!hub) throw new SyncError(503, 'not_available', 'The chat log needs the Node runtime')
  const store = createSyncStore(c.env)
  const { who, church } = await readCaller(c, store, { read: readCachedChurch })
  if (limited) await refuseOverChatLimit(c, c.env.CHAT_RATE_LIMITER, `chat:${who.deviceId}`, 'a device’s calls')
  if (church.state.chatLog !== true) {
    throw new SyncError(403, 'chat_not_enabled', 'Cloud chat is not enabled for this church')
  }
  requirePermission(church.state, who, permission)
  return { hub, store, who }
}

/**
 * POST /chat/churches/:churchId/messages: appends a message (201), or
 * finds its resend (200). Limited per member (a minute and a day; the PC:
 * its own minute only), then per church, all its devices together: a
 * member over theirs takes nothing from the church's.
 */
chat.post('/chat/churches/:churchId/messages', async (c) => {
  const { hub, store, who } = await chatCaller(c, CHAT_USE_PERMISSION)
  const input = parseChatAppend(await readJsonBody(c, CHAT_APPEND_MAX_BYTES))
  const sender = `chat:user:${who.userId ?? who.deviceId}`
  await refuseOverChatLimit(c, c.env.CHAT_USER_RATE_LIMITER, sender, 'a member’s messages a minute')
  if (!who.isServer) {
    await refuseOverChatLimit(c, c.env.CHAT_USER_DAILY_RATE_LIMITER, sender, 'a member’s messages a day')
  }
  await refuseOverChatLimit(c, c.env.CHAT_CHURCH_RATE_LIMITER, `chat:${who.churchId}`, 'a church’s messages')
  const stored = await appendChatMessage(store, hub, who, input)
  return c.json(stored, stored.duplicate ? 200 : 201)
})

/**
 * GET /chat/churches/:churchId/messages?after&wait&oldestSeq: the messages
 * after seq `after`. With `wait` (seconds), when there is nothing new (no
 * message, and no clear since the device's `oldestSeq`) it waits that long
 * for a change, then answers what is there, checking the caller again
 * first (a device removed meanwhile gets 401).
 */
chat.get('/chat/churches/:churchId/messages', async (c) => {
  const { hub, store, who } = await chatCaller(c, CHAT_USE_PERMISSION)
  const { after, waitMs, oldestSeq } = readChatListQuery((name) => c.req.query(name))
  if (waitMs === 0) return c.json(await listChatMessages(store, who.churchId, after))
  // Following before reading: a message in between still wakes it.
  const watch = await watchChat(hub, who.churchId)
  try {
    const now = await listChatMessages(store, who.churchId, after)
    const cleared = oldestSeq !== null && now.oldestSeq > oldestSeq
    if (now.messages.length > 0 || now.cursor !== after || cleared) return c.json(now)
    await watch.wait(waitMs, c.req.raw.signal)
    await chatCaller(c, CHAT_USE_PERMISSION, { limited: false })
    return c.json(await listChatMessages(store, who.churchId, after))
  } finally {
    watch.stop()
  }
})

/** DELETE /chat/churches/:churchId/messages: clears the church's chat (chat.manage). */
chat.delete('/chat/churches/:churchId/messages', async (c) => {
  const { hub, store, who } = await chatCaller(c, CHAT_MANAGE_PERMISSION)
  await clearChatLog(store, hub, who.churchId)
  return c.body(null, 204)
})

export default chat
