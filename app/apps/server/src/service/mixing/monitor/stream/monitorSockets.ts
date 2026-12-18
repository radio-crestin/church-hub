import type { ServerWebSocket } from 'bun'

import { joinMonitorStream } from './joinMonitorStream'
import { leaveMonitorStream } from './leaveMonitorStream'
import type { MonitorSink } from './types'
import type { WebSocketData } from '../../../../websocket'

type Socket = ServerWebSocket<WebSocketData>

const sinks = new WeakMap<Socket, MonitorSink>()

/** A listener's socket as the hub sends to it. */
function sinkOf(ws: Socket): MonitorSink {
  const existing = sinks.get(ws)
  if (existing) return existing
  const sink: MonitorSink = {
    // 0: dropped (closed); -1: queued behind backpressure, still sent.
    send: (message) => ws.send(message) !== 0,
    bufferedAmount: () => ws.getBufferedAmount(),
    close: (code, reason) => ws.close(code, reason),
  }
  sinks.set(ws, sink)
  return sink
}

/** A Monitor audio socket opened (its permission checked before the upgrade): it joins its mix's stream. */
export function openMonitorSocket(ws: Socket): void {
  const monitor = ws.data.monitor
  if (!monitor) return
  void joinMonitorStream(sinkOf(ws), monitor.mixKey, monitor.audioDevice)
}

export function closeMonitorSocket(ws: Socket): void {
  leaveMonitorStream(sinkOf(ws))
}
