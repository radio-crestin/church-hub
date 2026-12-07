import type { Context } from 'hono'
import { streamSSE } from 'hono/streaming'

/** A comment down each open stream, so proxies and phones keep it open. */
export const HEARTBEAT_MS = 15_000

/** What a stream's opener writes with. */
export interface EventSink {
  /** Queues one event: events go out one at a time, in order. */
  send(event: string, data: string): Promise<void>
  /** Ends the stream once what is queued has gone out. */
  close(): void
  /** Runs `cleanup` when the stream ends, however it ends. */
  onClose(cleanup: () => void): void
}

/**
 * A server-sent-event stream that `open` writes to, with what every stream
 * here needs: no caching, no proxy buffering, a comment every 15 s, and
 * its cleanups run when the client goes away or `close` is called.
 */
export function serveEventStream(
  c: Context,
  open: (sink: EventSink) => Promise<void> | void
): Response {
  c.header('Cache-Control', 'no-store')
  // nginx and its ingress would otherwise hold the events back.
  c.header('X-Accel-Buffering', 'no')
  return streamSSE(c, async (stream) => {
    let close = () => {}
    const closed = new Promise<void>((resolve) => {
      close = resolve
    })
    const cleanups: (() => void)[] = []
    let writing = Promise.resolve()
    const send = (event: string, data: string) => {
      writing = writing.then(() => stream.writeSSE({ event, data })).catch(() => close())
      return writing
    }
    stream.onAbort(() => close())
    const heartbeat = setInterval(() => {
      writing = writing.then(() => stream.write(': ping\n\n')).then(
        () => {},
        () => close()
      )
    }, HEARTBEAT_MS)

    try {
      await open({ send, close: () => close(), onClose: (cleanup) => cleanups.push(cleanup) })
      await closed
      await writing
    } finally {
      clearInterval(heartbeat)
      for (const cleanup of cleanups) cleanup()
    }
  })
}
