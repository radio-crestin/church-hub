import type { Context } from 'hono'
import { serveEventStream } from '../utils/serveEventStream'
import { sharedScreenKeys } from './sharedScreenKeys'
import { readExpiresAt } from './stateTtl'
import type { HubMessage, SharedScreenHub } from './types'

/**
 * A viewer's live stream of one shared screen, as server-sent events: the
 * last snapshot at once, then each new one (`snapshot`), until the link is
 * revoked or expires (`end`, then the stream closes). Every snapshot is the
 * whole state, so a viewer that missed some only needs the newest.
 */
export function streamSharedScreen(
  c: Context,
  hub: SharedScreenHub,
  kv: KVNamespace,
  channel: string
): Response {
  return serveEventStream(c, async ({ send, close, onClose }) => {
    let expiry: ReturnType<typeof setTimeout> | undefined
    const stopExpiry = () => {
      if (expiry !== undefined) clearTimeout(expiry)
    }
    onClose(stopExpiry)
    const end = (reason: string) => void send('end', JSON.stringify({ reason })).then(close)
    const expireAt = (expiresAt: number | null) => {
      stopExpiry()
      if (expiresAt === null) return
      expiry = setTimeout(() => end('expired'), Math.max(0, expiresAt - Date.now()))
    }
    const deliver = (snapshot: string) => {
      expireAt(readExpiresAt(JSON.parse(snapshot)))
      void send('snapshot', snapshot)
    }

    onClose(
      hub.subscribe(channel, (raw) => {
        const message = JSON.parse(raw) as HubMessage
        if (message.type === 'snapshot') return deliver(message.snapshot)
        end(message.reason)
      })
    )
    const stored = await kv.get(sharedScreenKeys.snapshot(channel))
    if (stored) deliver(stored)
  })
}
