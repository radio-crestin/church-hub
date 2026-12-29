import type { ServerWebSocket } from 'bun'

import { listenPermission } from './listenPermission'
import type { MonitorEnd } from './types'
import type { WebSocketData } from '../../../../websocket'
import { watchAccess } from '../../../../websocket/watchAccess'

const REFUSED: MonitorEnd = {
  code: 'refused',
  message: 'This account may not listen any more.',
}

/** A listener who may not listen any more is told and cut off. Returns the stop. */
export function watchListenerAccess(
  ws: ServerWebSocket<WebSocketData>,
  mixKey: string,
): () => void {
  return watchAccess(ws.data, [listenPermission(mixKey)], () => {
    ws.send(JSON.stringify({ type: 'error', ...REFUSED }))
    ws.close(1008, REFUSED.code)
  })
}
