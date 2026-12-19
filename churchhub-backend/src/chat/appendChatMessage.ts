import type { SharedScreenHub } from '../sharedScreens/types'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import type { SyncCaller } from '../sync/types'
import { publishChatNotice } from './chatNotices'
import { capChatLog } from './capChatLog'
import { chatPageKey, firstSeqOf } from './chatPageKey'
import { chatTailGeneration, loadChatTail, rememberChatTail } from './chatTailCache'
import { CHAT_PAGE_MAX_CHARS, CHAT_PAGE_MAX_MESSAGES } from './constants'
import type { ChatMessageRef, ChatPage, ChatTail } from './types'
import { writeChatPage } from './writeChatPage'

/** An append that keeps losing the race to concurrent ones gives up (503). */
const MAX_ATTEMPTS = 8

export interface ChatAppend {
  messageId: string
  keyId: string
  ciphertext: string
}

/** Waits a random, growing while, so racing writers stop colliding. */
const backOff = (attempt: number) =>
  new Promise((resolve) => setTimeout(resolve, (attempt + 1) * (20 + Math.random() * 80)))

/**
 * A page takes more messages while it holds less than its share and isn't
 * closed by a clear (an empty one never is: a clear has nothing to drop there).
 */
function isOpen(page: ChatPage): boolean {
  const chars = page.messages.reduce((sum, message) => sum + message.ciphertext.length, 0)
  const closed = page.closed && page.messages.length > 0
  return !closed && page.messages.length < CHAT_PAGE_MAX_MESSAGES && chars < CHAT_PAGE_MAX_CHARS
}

const refsOf = (page: ChatPage): ChatMessageRef[] =>
  page.messages.map(({ deviceId, messageId, seq, at }) => ({ deviceId, messageId, seq, at }))

/**
 * The device's earlier message with this id, in the newest page or the one
 * before, unless it is gone since (a clear, the retention, the size cap).
 */
function findResend({ keys, page }: ChatTail, deviceId: string, messageId: string) {
  if (!page) return null
  const oldestSeq = firstSeqOf(keys[0])
  const same = (ref: ChatMessageRef) =>
    ref.deviceId === deviceId && ref.messageId === messageId && ref.seq >= oldestSeq
  return page.messages.find(same) ?? page.carried.find(same) ?? null
}

/** The tail with the message added: to the newest page while open, else to a new page. */
function withMessage(churchId: string, tail: ChatTail, message: ChatPage['messages'][number]) {
  const { page, keys } = tail
  if (page && isOpen(page)) {
    const key = keys.at(-1) as string
    const next = { ...page, messages: [...page.messages, message], lastSeq: message.seq, closed: false }
    return { key, page: next, etag: tail.etag, keys }
  }
  const key = chatPageKey(churchId, message.seq)
  const next: ChatPage = {
    messages: [message],
    lastSeq: message.seq,
    // A closed page's messages are being cleared: their resends are new ones.
    carried: page && !page.closed ? refsOf(page) : [],
    closed: false,
  }
  return { key, page: next, etag: null, keys: [...keys, key] }
}

/**
 * Appends the device's message to the church's log with the next seq,
 * unless the device already sent one with this id (then its seq again,
 * `duplicate`). Every write is conditional on the page's ETag (or its
 * absence), so concurrent appends, on any replica, never lose or reorder
 * a message: the one refused reads the log again and retries. Each new
 * page drops the oldest ones past the church's size cap (capChatLog).
 */
export async function appendChatMessage(
  store: SyncStore,
  hub: SharedScreenHub,
  who: SyncCaller,
  input: ChatAppend,
  now = Date.now()
): Promise<{ seq: number; at: number; duplicate: boolean }> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tail = await loadChatTail(store, who.churchId, { fresh: attempt > 0 })
    const resend = findResend(tail, who.deviceId, input.messageId)
    if (resend) return { seq: resend.seq, at: resend.at, duplicate: true }

    const message = {
      seq: (tail.page?.lastSeq ?? 0) + 1,
      messageId: input.messageId,
      deviceId: who.deviceId,
      userId: who.userId,
      keyId: input.keyId,
      ciphertext: input.ciphertext,
      at: now,
    }
    const next = withMessage(who.churchId, tail, message)
    const since = chatTailGeneration()
    const etag = await writeChatPage(store, next.key, next.page, next.etag)
    if (etag !== null) {
      // A new page is where the log grows past its size cap.
      const capped = next.etag === null ? await capChatLog(store, who.churchId) : new Set<string>()
      const keys = next.keys.filter((key) => !capped.has(key))
      rememberChatTail(who.churchId, { keys, page: next.page, etag }, since)
      await publishChatNotice(hub, who.churchId)
      return { seq: message.seq, at: now, duplicate: false }
    }
    await backOff(attempt)
  }
  throw new SyncError(503, 'busy', 'Too many concurrent writes, try again')
}
