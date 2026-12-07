import type { Context } from 'hono'
import { streamSSE } from 'hono/streaming'
import { HEARTBEAT_MS } from './constants'
import { sharedScreenKeys } from './sharedScreenKeys'
import { readExpiresAt } from './stateTtl'
import type { HubMessage, SharedScreenHub } from './types'

/**
 * A viewer's live stream of one shared screen, as server-sent events: the
 * last snapshot at once, then each new one (`snapshot`), until the link is
 * revoked or expires (`end`, then the stream closes). Every snapshot is the
 * whole state, so a viewer that missed some only needs the newest. A
 * comment every 15 s keeps proxies and phones from closing it.
 */
export function streamSharedScreen(
  c: Context,
  hub: SharedScreenHub,
  kv: KVNamespace,
  channel: string
): Response {
  c.header('Cache-Control', 'no-store')
  // nginx and its ingress would otherwise hold the events back.
  c.header('X-Accel-Buffering', 'no')
  return streamSSE(c, async (stream) => {
    let finish = () => {}
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    // One write at a time, in order.
    let writing = Promise.resolve()
    const write = (event: string, data: string) => {
      writing = writing
        .then(() => stream.writeSSE({ event, data }))
        .catch(() => finish())
      return writing
    }
    let expiry: ReturnType<typeof setTimeout> | undefined
    const stopExpiry = () => {
      if (expiry !== undefined) clearTimeout(expiry)
    }
    const expireAt = (expiresAt: number | null) => {
      stopExpiry()
      if (expiresAt === null) return
      expiry = setTimeout(() => {
        void write('end', JSON.stringify({ reason: 'expired' })).then(finish)
      }, Math.max(0, expiresAt - Date.now()))
    }
    const deliver = (snapshot: string) => {
      expireAt(readExpiresAt(JSON.parse(snapshot)))
      void write('snapshot', snapshot)
    }

    const unsubscribe = hub.subscribe(channel, (raw) => {
      const message = JSON.parse(raw) as HubMessage
      if (message.type === 'snapshot') return deliver(message.snapshot)
      void write('end', JSON.stringify({ reason: message.reason })).then(finish)
    })
    stream.onAbort(finish)
    const heartbeat = setInterval(() => {
      writing = writing.then(() => stream.write(': ping\n\n')).then(
        () => {},
        () => finish()
      )
    }, HEARTBEAT_MS)

    try {
      const stored = await kv.get(sharedScreenKeys.snapshot(channel))
      if (stored) deliver(stored)
      await finished
      await writing
    } finally {
      clearInterval(heartbeat)
      stopExpiry()
      unsubscribe()
    }
  })
}
