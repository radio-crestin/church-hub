import type { ServerWebSocket } from 'bun'

import type { StreamSink } from './createStreamRelay'
import type { WebSocketData } from '../../websocket'
import { waitingBytes } from '../../websocket/waitingBytes'

type Socket = ServerWebSocket<WebSocketData>

const sinks = new WeakMap<Socket, StreamSink>()

/** A screen's stream socket as a relay sends to it. */
export function streamSinkOf(ws: Socket): StreamSink {
  const existing = sinks.get(ws)
  if (existing) return existing
  const sink: StreamSink = {
    // 0: dropped (closed); -1: queued behind backpressure, still sent.
    send: (message) => ws.send(message) !== 0,
    bufferedAmount: () => waitingBytes(ws),
    close: () => ws.close(1000, 'share ended'),
  }
  sinks.set(ws, sink)
  return sink
}
