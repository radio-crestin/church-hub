import type { ServerWebSocket } from 'bun'

import { commandPermissions } from './commandPermissions'
import type { WebSocketData } from './index'
import { socketHolds } from './socketAuth'
import { wsLogger } from '../utils/fileLogger'

/** Each socket's commands so far, so the next one runs after them. */
const queues = new WeakMap<WebSocketData, Promise<void>>()

/**
 * Runs a socket's command once its account may send it, in the order the
 * socket sent them (a volume drag stays in order); else answers
 * `command_refused` with the permissions it needs. A message that is no
 * command does nothing.
 */
export function guardCommand(
  ws: ServerWebSocket<WebSocketData>,
  type: string,
  run: () => void,
): void {
  const needed = commandPermissions(type)
  if (!needed) {
    wsLogger.debug(`Not a command: '${type}' from ${ws.data.clientId}`)
    return
  }
  const previous = queues.get(ws.data) ?? Promise.resolve()
  const next = previous
    .then(async () => {
      if (await socketHolds(ws.data, needed)) return run()
      wsLogger.warn(
        `Refused '${type}' from ${ws.data.clientId}: needs ${needed.join(' or ')}`,
      )
      ws.send(
        JSON.stringify({
          type: 'command_refused',
          payload: { command: type, permissions: needed },
        }),
      )
    })
    .catch((error) => wsLogger.error(`Command '${type}' failed: ${error}`))
  queues.set(ws.data, next)
}
