import type { ServerWebSocket } from 'bun'

import type { WebSocketData } from './index'
import { sendToClient } from './sendToClient'
import { socketHolds } from './socketAuth'
import type { Permission } from '../service/users'
import { wsLogger } from '../utils/fileLogger'

/**
 * Who sees what the screens show now (the presentation's state, its
 * highlights, the verse slideshow's timer): as GET /api/presentation/state
 * checks it. The Public account, with songs and the Bible only, doesn't.
 */
export const SCREEN_VIEWERS: readonly Permission[] = ['control_room.view']

/** Each socket's held messages so far, so the next one goes after them. */
const queues = new WeakMap<WebSocketData, Promise<void>>()

/**
 * Sends a message to a socket only when its account holds one of these
 * permissions (looked up again as socketHolds does), in the order it was
 * given (sendToClient): a socket that may not read the data over REST
 * doesn't get it pushed.
 */
export function sendWhereHeld(
  ws: ServerWebSocket<WebSocketData>,
  message: string,
  permissions: readonly Permission[],
): void {
  const previous = queues.get(ws.data) ?? Promise.resolve()
  const next = previous
    .then(async () => {
      if (await socketHolds(ws.data, permissions)) sendToClient(ws, message)
    })
    .catch((error) =>
      wsLogger.error(`Failed to send to ${ws.data.clientId}: ${error}`),
    )
  queues.set(ws.data, next)
}
