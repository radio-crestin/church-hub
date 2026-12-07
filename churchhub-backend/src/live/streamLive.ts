import type { Context } from 'hono'
import type { SyncStore } from '../sync/state/ChurchState'
import { serveEventStream } from '../utils/serveEventStream'
import { LIVE_RECHECK_MS } from './constants'
import type { LiveMessage, LiveRegistry } from './types'

/** Who opened the stream, and whether they still may follow it. */
export interface LiveStreamCaller {
  deviceId: string
  /** False once the device is revoked or its user may no longer view. */
  stillAllowed: () => Promise<boolean>
}

/**
 * A church's live stream, as server-sent events: `hello` first (the
 * snapshot, and this connection's `peerId`), then `state` for every
 * accepted change in seq order (the writer's own too) and `lease` when the
 * PC takes, releases or loses its lease. Changes arriving before the hello
 * is out wait for it; one it already holds is not sent again. The caller
 * is checked again every few seconds, and the stream ends once they may
 * no longer follow it.
 */
export function streamLive(
  c: Context,
  registry: LiveRegistry,
  store: SyncStore,
  churchId: string,
  peerId: string,
  caller: LiveStreamCaller
): Response {
  return serveEventStream(c, async ({ send, close, onClose }) => {
    onClose(registry.openStream(churchId, caller.deviceId, peerId, close))
    const recheck = setInterval(async () => {
      if (!(await caller.stillAllowed())) close()
    }, LIVE_RECHECK_MS)
    onClose(() => clearInterval(recheck))

    let sentSeq = -1
    const deliver = (message: LiveMessage, data: string) => {
      if (message.type === 'lease') return void send('lease', data)
      if (message.change.seq <= sentSeq) return
      sentSeq = message.change.seq
      void send('state', data)
    }
    let waiting: [LiveMessage, string][] | null = []
    onClose(
      registry.subscribe(churchId, (message, data) =>
        waiting ? waiting.push([message, data]) : deliver(message, data)
      )
    )
    const hello = await registry.snapshot(store, churchId)
    sentSeq = hello.seq
    void send('hello', JSON.stringify({ ...hello, peerId }))
    const early = waiting
    waiting = null
    for (const [message, data] of early) deliver(message, data)
  })
}
