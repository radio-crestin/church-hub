import { sealCloudChatEntry } from '@church-hub/chat-crypto'

import {
  type DeviceChatKeyRing,
  readDeviceChatKeys,
} from '~/features/chat-keys'
import { canKeepChatKeys } from '~/features/chat-keys/service/canKeepChatKeys'
import { createLogger } from '~/utils/logger'
import { readChatOutbox, upsertChatOutbox } from './chatOutbox'
import { cloudChatRequest } from './cloudChatRequest'
import { type LoggedChatMessage, openLoggedMessage } from './openLoggedMessage'
import type { CloudChatEntry, CloudChatStatus, CloudChatTarget } from '../types'

const logger = createLogger('chat-cloud')

/** How long a read waits on the log for something new (its most is 25 s). */
const WAIT_SECONDS = 25
/** After a failure (offline, the backend down), try again after this, doubling. */
const FIRST_BACKOFF_MS = 2_000
const MAX_BACKOFF_MS = 60_000
/** A church whose cloud chat is off is asked again after this. */
const OFF_RECHECK_MS = 5 * 60_000

interface ChatMessageList {
  messages: LoggedChatMessage[]
  cursor: number
  more: boolean
}

const state = {
  status: 'none' as CloudChatStatus,
  target: null as CloudChatTarget | null,
  ring: null as DeviceChatKeyRing | null,
  entries: [] as CloudChatEntry[],
  /** Each room's last clear, by the seq it reaches: what came up to it is gone. */
  clears: new Map<number, number>(),
  /** The ids of the entries opened so far: one listed again is a replay. */
  opened: new Set<string>(),
  /** Whether the log held an entry under this device's current key yet. */
  sawCurrent: false,
  /**
   * A newer generation the PC wrote with after this device's current one,
   * which this device lacks: its messages wait until it has it.
   */
  staleKey: null as string | null,
  cursor: 0,
  version: 0,
}
const listeners = new Set<() => void>()
let wake: (() => void) | null = null
/** The read under way, cut short when a message is written. */
let poll: AbortController | null = null

const statusKey = (churchId: string) =>
  `church-hub:chat-cloud-status:${churchId}`

function changed(): void {
  state.version += 1
  for (const listener of listeners) listener()
}

function setStatus(status: CloudChatStatus): void {
  if (state.status === status) return
  state.status = status
  // Kept for a start offline: chat shows (its outbox waiting) only where it was on.
  if (state.target && (status === 'on' || status === 'off')) {
    localStorage.setItem(statusKey(state.target.churchId), status)
  }
  changed()
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    wake = () => {
      clearTimeout(timer)
      resolve()
    }
  })

/**
 * Sends what waits in the outbox, oldest first; false when the log can't
 * take it now. Nothing goes while the PC writes with a newer generation
 * than this device holds (noteStaleKey).
 */
async function flushOutbox(
  target: CloudChatTarget,
  ring: DeviceChatKeyRing,
): Promise<boolean> {
  const current = ring.keys.find((key) => key.id === ring.current)
  if (!current) return false
  // Sealed with a key the church moved on from, the removed would read it.
  if (state.staleKey) return true
  for (const item of readChatOutbox(target.churchId)) {
    const sealed = await sealCloudChatEntry(
      {
        v: 1,
        kind: 'message',
        room: item.room,
        roomName: item.roomName,
        text: item.text,
        name: item.name,
        sentAt: item.sentAt,
        sender: target.userUuid,
        device: item.device,
      },
      current,
      { churchId: target.churchId, messageId: item.messageId },
    )
    const { status } = await cloudChatRequest(target, 'POST', '', {
      body: { messageId: item.messageId, ...sealed },
    })
    if (status !== 200 && status !== 201 && status !== 400) return false
    if (status === 400) {
      logger.warn(`The chat log refused message ${item.messageId} for good`)
    }
    // Taken (or refused for good: it would block every message after it).
    upsertChatOutbox(target.churchId, (items) =>
      items.filter((kept) => kept.messageId !== item.messageId),
    )
  }
  return true
}

/**
 * Notes when the PC (the log names no user) writes with a generation this
 * device lacks after one under its current key: the key changed (someone
 * was removed) while this device was away from the PC.
 */
function noteStaleKey(logged: LoggedChatMessage, ring: DeviceChatKeyRing) {
  if (logged.keyId === ring.current) state.sawCurrent = true
  const known = ring.keys.some((key) => key.id === logged.keyId)
  if (known || logged.userId !== null || !state.sawCurrent) return
  if (state.staleKey === logged.keyId) return
  state.staleKey = logged.keyId
  logger.warn(
    `The PC writes with chat key ${logged.keyId}, which this device lacks: its messages wait until it reaches the PC`,
  )
  changed()
}

/** Reads the log after the cursor; the HTTP status of the last read. */
async function read(
  target: CloudChatTarget,
  ring: DeviceChatKeyRing,
  waitSeconds: number,
) {
  for (let wait = waitSeconds; ; wait = 0) {
    poll = new AbortController()
    const { status, body } = await cloudChatRequest<ChatMessageList>(
      target,
      'GET',
      `?after=${state.cursor}&wait=${wait}`,
      { waitSeconds: wait, signal: poll.signal },
    )
    if (status !== 200) return { status, code: body.code }
    for (const logged of body.messages) {
      noteStaleKey(logged, ring)
      if (state.opened.has(logged.messageId)) {
        logger.warn(`Chat message seq ${logged.seq} replays an earlier one`)
        continue
      }
      const entry = await openLoggedMessage(logged, ring, target.churchId)
      if (entry) state.opened.add(logged.messageId)
      if (entry && 'clear' in entry) {
        const reach = Math.max(entry.before, state.clears.get(entry.clear) ?? 0)
        state.clears.set(entry.clear, reach)
        state.entries = state.entries.filter(
          (kept) => kept.room !== entry.clear || kept.seq > reach,
        )
      } else if (entry && entry.seq > (state.clears.get(entry.room) ?? 0)) {
        state.entries.push(entry)
      }
    }
    state.cursor = body.cursor
    if (body.messages.length > 0) changed()
    if (!body.more) return { status, code: undefined }
  }
}

async function run(target: CloudChatTarget): Promise<void> {
  let backoff = FIRST_BACKOFF_MS
  let waitSeconds = 0
  for (;;) {
    // A new generation may have come with the last PC sync: read the ring each round.
    const ring = await readDeviceChatKeys(target.churchId)
    if (!ring) return setStatus('none')
    state.ring = ring
    if (state.staleKey && ring.keys.some((key) => key.id === state.staleKey)) {
      state.staleKey = null
      changed()
    }
    try {
      const flushed = await flushOutbox(target, ring)
      const { status, code } = await read(
        target,
        ring,
        flushed ? waitSeconds : 0,
      )
      if (status === 403 && code === 'chat_not_enabled') {
        setStatus('off')
        await sleep(OFF_RECHECK_MS)
        continue
      }
      if (status === 401 || status === 403) return setStatus('none')
      if (status !== 200 || !flushed) throw new Error(`HTTP ${status}`)
      setStatus('on')
      backoff = FIRST_BACKOFF_MS
      waitSeconds = WAIT_SECONDS
    } catch (error) {
      // Cut short for a message to send: go again now, once. Left set, a send
      // failing offline would find it still aborted and retry with no pause.
      if (poll?.signal.aborted) {
        poll = null
        continue
      }
      // Offline, or the backend is away: the outbox waits, and so does the next read.
      logger.debug('cloud chat round failed, retrying', error)
      if (state.status === 'checking') setStatus('none')
      await sleep(backoff)
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
    }
  }
}

/**
 * Follows the church's cloud chat log for as long as the page lives, on a
 * device that chats through it (the PC is off): reads it (a long poll),
 * decrypts it with the device's keys, and sends the outbox. Once only.
 */
export function startCloudChat(target: CloudChatTarget): void {
  if (state.target || !canKeepChatKeys()) return
  state.target = target
  // Where it was on (or off) last time, it shows so at once, until the log answers.
  const known = localStorage.getItem(statusKey(target.churchId))
  setStatus(known === 'on' || known === 'off' ? known : 'checking')
  // Back online: the outbox goes now, not after the failure's wait.
  window.addEventListener('online', wakeCloudChat)
  void run(target)
}

/** A message was written: send it now rather than after the current wait. */
export function wakeCloudChat(): void {
  poll?.abort()
  wake?.()
}

/** The store's version, for useSyncExternalStore. */
export const cloudChatVersion = () => state.version

/** Calls back when anything in the cloud chat changes. */
export function subscribeCloudChat(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** What the store holds now. */
export const readCloudChat = () => ({
  status: state.status,
  staleKey: state.staleKey,
  target: state.target,
  entries: state.entries,
  clears: state.clears,
})

/** Shown to listeners after an outbox change, before the log has it. */
export const cloudChatChanged = changed
