import type { ServerWebSocket } from 'bun'

import type { WebSocketData } from './index'

/** How much of what a client was sent it hasn't taken: on its socket, and on the encrypted link it came over. */
export const waitingBytes = (
  ws: ServerWebSocket<Pick<WebSocketData, 'link'>>,
): number => ws.getBufferedAmount() + (ws.data.link?.waiting() ?? 0)
