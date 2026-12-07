import type { Context } from 'hono'
import { randomId } from '../sync/randomId'
import type { SyncStore } from '../sync/state/ChurchState'
import { serveEventStream } from '../utils/serveEventStream'
import type { LiveMessage, LiveRegistry } from './types'

/**
 * A church's live stream, as server-sent events: `hello` first (the
 * snapshot, and this connection's `peerId`), then `state` for every
 * accepted change in seq order (the writer's own too) and `lease` when the
 * PC takes, releases or loses its lease. Changes arriving before the hello
 * is out wait for it; one it already holds is not sent again.
 */
export function streamLive(
  c: Context,
  registry: LiveRegistry,
  store: SyncStore,
  churchId: string
): Response {
  return serveEventStream(c, async ({ send, onClose }) => {
    let sentSeq = -1
    const deliver = (message: LiveMessage) => {
      if (message.type === 'lease') return void send('lease', JSON.stringify({ lease: message.lease }))
      if (message.change.seq <= sentSeq) return
      sentSeq = message.change.seq
      void send('state', JSON.stringify(message.change))
    }
    let waiting: LiveMessage[] | null = []
    onClose(
      registry.subscribe(churchId, (message) =>
        waiting ? waiting.push(message) : deliver(message)
      )
    )
    const hello = await registry.snapshot(store, churchId)
    sentSeq = hello.seq
    void send('hello', JSON.stringify({ ...hello, peerId: randomId(16) }))
    const early = waiting
    waiting = null
    for (const message of early) deliver(message)
  })
}
