import type { ServerWebSocket } from 'bun'

import { joinMonitorStream } from './joinMonitorStream'
import { leaveMonitorStream } from './leaveMonitorStream'
import type { MonitorSink } from './types'
import { watchListenerAccess } from './watchListenerAccess'
import type { WebSocketData } from '../../../../websocket'
import { waitingBytes } from '../../../../websocket/waitingBytes'

type Socket = ServerWebSocket<WebSocketData>

const sinks = new WeakMap<Socket, MonitorSink>()
const accessWatches = new WeakMap<Socket, () => void>()

/** A listener's socket as the hub sends to it. */
function sinkOf(ws: Socket): MonitorSink {
  const existing = sinks.get(ws)
  if (existing) return existing
  const sink: MonitorSink = {
    // 0: dropped (closed); -1: queued behind backpressure, still sent.
    send: (message) => ws.send(message) !== 0,
    bufferedAmount: () => waitingBytes(ws),
    close: (code, reason) => ws.close(code, reason),
  }
  sinks.set(ws, sink)
  return sink
}

/** A socket of Listen opened (its permission checked before the upgrade, and while it listens): it joins its mix's stream. */
export function openMonitorSocket(ws: Socket): void {
  const monitor = ws.data.monitor
  if (!monitor) return
  accessWatches.set(ws, watchListenerAccess(ws, monitor.mixKey))
  void joinMonitorStream(sinkOf(ws), monitor.mixKey)
}

export function closeMonitorSocket(ws: Socket): void {
  accessWatches.get(ws)?.()
  leaveMonitorStream(sinkOf(ws))
}
