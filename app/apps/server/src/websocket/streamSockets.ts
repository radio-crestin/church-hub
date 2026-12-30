import type { ServerWebSocket } from 'bun'

import type { WebSocketData } from './index'
import { sendToClient } from './sendToClient'
import type { PresentationState } from '../service/presentation/types'
import { listStreamScreens, readStreamView } from '../service/stream-screens'

/**
 * The livestream screens OBS draws from another computer with no encryption
 * (http/lan-door). Kept apart from every other client, so a broadcast reaches
 * them only when it is sent to them here: what the stream shows, nothing else.
 */
const streamSockets = new Set<ServerWebSocket<WebSocketData>>()

const presentationMessage = (state?: PresentationState) => ({
  type: 'presentation_state',
  payload: readStreamView(state),
})

export function openStreamSocket(
  ws: ServerWebSocket<WebSocketData>,
  currentScene: string | null,
) {
  if (listStreamScreens().length === 0) {
    ws.close(4403, 'encrypted_only')
    return
  }
  streamSockets.add(ws)
  sendToClient(ws, JSON.stringify(presentationMessage()))
  if (!currentScene) return
  sendToClient(
    ws,
    JSON.stringify({
      type: 'obs_current_scene',
      payload: { sceneName: currentScene, updatedAt: Date.now() },
    }),
  )
}

export function closeStreamSocket(ws: ServerWebSocket<WebSocketData>) {
  streamSockets.delete(ws)
}

/** Only the clock is answered: a livestream screen commands nothing. */
export function streamSocketMessage(
  ws: ServerWebSocket<WebSocketData>,
  message: string | Buffer,
) {
  let type: unknown
  try {
    type = JSON.parse(message.toString())?.type
  } catch {
    return
  }
  if (type === 'ping') {
    sendToClient(ws, JSON.stringify({ type: 'pong', now: Date.now() }))
  }
}

/** A message to the livestream screens, written only when one is open. */
export function sendToStreamScreens(write: () => { type: string } | null) {
  if (streamSockets.size === 0) return
  const message = write()
  if (!message) return
  const text = JSON.stringify(message)
  for (const ws of streamSockets) sendToClient(ws, text)
}

/** What the livestream shows changed. */
export const sendStreamView = (state: PresentationState) =>
  sendToStreamScreens(() => presentationMessage(state))

/** The OBS scene changed: the screens ask for it, and for their look in it. */
export function sendSceneOfStream() {
  const updatedAt = Date.now()
  sendToStreamScreens(() => ({
    type: 'obs_scenes_changed',
    payload: { updatedAt },
  }))
  if (streamSockets.size === 0) return
  for (const { id } of listStreamScreens()) {
    sendToStreamScreens(() => ({
      type: 'screen_config_updated',
      payload: { screenId: id, updatedAt },
    }))
  }
}
