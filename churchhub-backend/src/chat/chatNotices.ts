import type { SharedScreenHub } from '../sharedScreens/types'
import { forgetChatTail } from './chatTailCache'

/** This process, so a notice of its own write keeps the tail it just cached. */
const PROCESS_ID = crypto.randomUUID()

const channelOf = (churchId: string) => `chat:${churchId}`

/** Tells the church's waiting list calls, on every replica, that its log changed. */
export async function publishChatNotice(hub: SharedScreenHub, churchId: string): Promise<void> {
  await hub.publish(channelOf(churchId), PROCESS_ID)
}

/**
 * Follows the church's notices from now on: `wait` resolves at once if
 * one came since the last wait, else at the next one, after `ms`, or once
 * `signal` aborts. Another replica's notice drops the cached tail first,
 * so the list after it reads the bucket.
 */
export function watchChat(hub: SharedScreenHub, churchId: string) {
  let noticed = false
  let wake: (() => void) | null = null
  const stop = hub.subscribe(channelOf(churchId), (from) => {
    if (from !== PROCESS_ID) forgetChatTail(churchId)
    noticed = true
    wake?.()
  })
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
  return { wait, stop }
}
