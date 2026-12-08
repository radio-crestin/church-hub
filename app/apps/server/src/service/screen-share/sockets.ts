import type { ServerWebSocket } from 'bun'

import {
  closeIngest,
  closeViewer,
  openIngest,
  openViewer,
  relayIngestMessage,
  type StreamSink,
  viewerMessage,
} from './relay'
import { endScreenShareSession, frameArrived, isShareReplaced } from './session'
import type { WebSocketData } from '../../websocket'

type Socket = ServerWebSocket<WebSocketData>

const sinks = new WeakMap<Socket, StreamSink>()

/** A screen's stream socket as the relay sends to it. */
function sinkOf(ws: Socket): StreamSink {
  const existing = sinks.get(ws)
  if (existing) return existing
  const sink: StreamSink = {
    // 0: dropped (closed); -1: queued behind backpressure, still sent.
    send: (message) => ws.send(message) !== 0,
    bufferedAmount: () => ws.getBufferedAmount(),
    close: () => ws.close(1000, 'share ended'),
  }
  sinks.set(ws, sink)
  return sink
}

/**
 * The desktop app's stream socket puts the share on the screens as it opens
 * (its token was checked before the upgrade, and its capture is running): it
 * sends nothing until a screen watches, and none watches before that. Each
 * screen then switches on its own first drawn frame.
 */
export function openScreenShareSocket(ws: Socket) {
  if (ws.data.screenShare !== 'ingest') return openViewer(sinkOf(ws))
  openIngest(ws)
  frameArrived()
}

export function screenShareSocketMessage(ws: Socket, message: string | Buffer) {
  if (ws.data.screenShare === 'viewer') {
    if (typeof message === 'string') viewerMessage(sinkOf(ws), message)
    return
  }
  if (typeof message === 'string') return
  // Other content replaced the share on the screens: the share ends.
  if (isShareReplaced()) {
    endScreenShareSession()
    return
  }
  relayIngestMessage(
    ws,
    new Uint8Array(message.buffer, message.byteOffset, message.byteLength),
  )
}

export function closeScreenShareSocket(ws: Socket) {
  if (ws.data.screenShare === 'ingest') closeIngest(ws)
  else closeViewer(sinkOf(ws))
}
