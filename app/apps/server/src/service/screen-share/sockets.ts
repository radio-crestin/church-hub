import type { ServerWebSocket } from 'bun'

import {
  closeIngest,
  closeViewer,
  openIngest,
  openViewer,
  relayIngestMessage,
  viewerMessage,
} from './relay'
import { endScreenShareSession, isScreenShareActive } from './session'
import type { WebSocketData } from '../../websocket'
import { getPresentationState } from '../presentation/presentation-state'

type Socket = ServerWebSocket<WebSocketData>

/** Other content replaced the share on the screens: the share ends. */
function shareReplaced() {
  return (
    isScreenShareActive() &&
    getPresentationState().temporaryContent?.type !== 'screen_share'
  )
}

export function openScreenShareSocket(ws: Socket) {
  if (ws.data.screenShare === 'ingest') openIngest(ws)
  else openViewer(ws)
}

export function screenShareSocketMessage(ws: Socket, message: string | Buffer) {
  if (ws.data.screenShare === 'viewer') {
    if (typeof message === 'string') viewerMessage(ws, message)
    return
  }
  if (typeof message === 'string') return
  if (shareReplaced()) {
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
  else closeViewer(ws)
}
