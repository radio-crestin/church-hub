import type { ServerWebSocket } from 'bun'

import { commandPermissions } from './commandPermissions'
import type { WebSocketData } from './index'
import { socketHolds } from './socketAuth'
import { wsLogger } from '../utils/fileLogger'

/** Each socket's commands so far, so the next one runs after them. */
const queues = new WeakMap<WebSocketData, Promise<void>>()

/** Tells a socket its command didn't run, and which permissions would run it. */
function refuse(
  ws: ServerWebSocket<WebSocketData>,
  command: string,
  permissions: readonly string[],
): void {
  ws.send(
    JSON.stringify({
      type: 'command_refused',
      payload: { command, permissions },
    }),
  )
}

/**
 * Runs a socket's command once its account may send it, in the order the
 * socket sent them (a volume drag stays in order); else answers
 * `command_refused` with the permissions it needs. A command no one may
 * send (not in commandPermissions) is refused with none.
 */
export function guardCommand(
  ws: ServerWebSocket<WebSocketData>,
  type: string,
  run: () => void,
): void {
  const needed = commandPermissions(type)
  if (!needed) {
    wsLogger.warn(`Refused unknown command '${type}' from ${ws.data.clientId}`)
    return refuse(ws, type, [])
  }
  const previous = queues.get(ws.data) ?? Promise.resolve()
  const next = previous
    .then(async () => {
      if (await socketHolds(ws.data, needed)) return run()
      wsLogger.warn(
        `Refused '${type}' from ${ws.data.clientId}: needs ${needed.join(' or ')}`,
      )
      refuse(ws, type, needed)
    })
    .catch((error) => wsLogger.error(`Command '${type}' failed: ${error}`))
  queues.set(ws.data, next)
}
