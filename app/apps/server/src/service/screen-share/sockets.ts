import type { ServerWebSocket } from 'bun'

import {
  closeIngest,
  closeViewer,
  openIngest,
  openViewer,
  relayIngestMessage,
  viewerMessage,
} from './relay'
import { endScreenShareSession, frameArrived, isShareReplaced } from './session'
import { streamSinkOf } from './streamSinkOf'
import type { WebSocketData } from '../../websocket'

type Socket = ServerWebSocket<WebSocketData>

/**
 * The desktop app's stream socket puts the share on the screens as it opens
 * (its token was checked before the upgrade, and its capture is running): it
 * sends nothing until a screen watches, and none watches before that. Each
 * screen then switches on its own first drawn frame.
 */
export function openScreenShareSocket(ws: Socket) {
  if (ws.data.screenShare !== 'ingest') {
    return openViewer(streamSinkOf(ws), {
      ...ws.data.inBand,
      guest: ws.data.guest,
    })
  }
  openIngest(ws)
  frameArrived()
}

export function screenShareSocketMessage(ws: Socket, message: string | Buffer) {
  if (ws.data.screenShare === 'viewer') {
    if (typeof message === 'string') viewerMessage(streamSinkOf(ws), message)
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
  else closeViewer(streamSinkOf(ws))
}
