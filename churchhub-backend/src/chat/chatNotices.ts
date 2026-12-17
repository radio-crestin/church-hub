import type { SharedScreenHub } from '../sharedScreens/types'
import { forgetChatTail } from './chatTailCache'

/** This process, so a notice of its own write keeps the tail it just cached. */
const PROCESS_ID = crypto.randomUUID()
/**
 * How long a church's subscription outlives its last waiting call: a
 * device's next long poll comes within it, so the subscription (async on
 * Redis) is already on and no notice falls between two polls.
 */
const LINGER_MS = 60_000

const channelOf = (churchId: string) => `chat:${churchId}`

interface Followed {
  watchers: Set<() => void>
  stop: () => void
  /** The subscription is on, and the tail cached before it dropped. */
  ready: Promise<void>
  idle: ReturnType<typeof setTimeout> | null
}

/** Per hub (one per process; tests make their own), each church's one subscription. */
const followedByHub = new WeakMap<SharedScreenHub, Map<string, Followed>>()

function follow(hub: SharedScreenHub, churchId: string): Followed {
  const followed = followedByHub.get(hub) ?? new Map<string, Followed>()
  followedByHub.set(hub, followed)
  let entry = followed.get(churchId)
  if (!entry) {
    const watchers = new Set<() => void>()
    const stop = hub.subscribe(channelOf(churchId), (from) => {
      // Another replica wrote: the tail cached here is behind.
      if (from !== PROCESS_ID) forgetChatTail(churchId)
      for (const notice of [...watchers]) notice()
    })
    // Until now no notice reached this process: a tail it cached may be behind.
    const ready = hub.subscribed(channelOf(churchId)).then(() => forgetChatTail(churchId))
    entry = { watchers, stop, ready, idle: null }
    followed.set(churchId, entry)
  }
  if (entry.idle) clearTimeout(entry.idle)
  entry.idle = null
  return entry
}

function unfollowLater(hub: SharedScreenHub, churchId: string, entry: Followed): void {
  if (entry.watchers.size > 0) return
  entry.idle = setTimeout(() => {
    entry.stop()
    followedByHub.get(hub)?.delete(churchId)
  }, LINGER_MS)
  ;(entry.idle as { unref?: () => void }).unref?.()
}

/** Tells the church's waiting list calls, on every replica, that its log changed. */
export async function publishChatNotice(hub: SharedScreenHub, churchId: string): Promise<void> {
  await hub.publish(channelOf(churchId), PROCESS_ID)
}

/**
 * Follows the church's notices from now on: once it resolves the
 * subscription is on, so a list read after it misses no write. `wait`
 * resolves at once if one came since the last wait, else at the next one,
 * after `ms`, or once `signal` aborts. Another replica's notice drops the
 * cached tail first, so the list after it reads the bucket. `stop` when done.
 */
export async function watchChat(hub: SharedScreenHub, churchId: string) {
  const entry = follow(hub, churchId)
  let noticed = false
  let wake: (() => void) | null = null
  const notice = () => {
    noticed = true
    wake?.()
  }
  entry.watchers.add(notice)
  const wait = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve) => {
      if (noticed || signal?.aborted) {
        noticed = false
        return resolve()
      }
      const done = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', done)
        wake = null
        noticed = false
        resolve()
      }
      const timer = setTimeout(done, ms)
      signal?.addEventListener('abort', done)
      wake = done
    })
  const stop = () => {
    entry.watchers.delete(notice)
    unfollowLater(hub, churchId, entry)
  }
  await entry.ready
  return { wait, stop }
}
