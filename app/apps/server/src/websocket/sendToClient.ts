import type { ServerWebSocket } from 'bun'

/**
 * The most a client's socket buffers (Bun's default is 16 MB each): a slow
 * client (a phone on a weak link, a frozen window) stops there instead of
 * holding the sidecar's memory. Above a screen share's largest keyframe.
 */
export const WEBSOCKET_BACKPRESSURE_LIMIT = 4 * 1024 * 1024

/** A behind client's missed messages: the newest of each type only. */
const held = new WeakMap<ServerWebSocket<unknown>, Map<string, string>>()

const TYPE = /^\{"type":"([^"]+)"/

/** Messages are `{"type":…}` JSON; one of a type replaces the one before. */
const typeOf = (message: string) => TYPE.exec(message)?.[1] ?? ''

function hold(ws: ServerWebSocket<unknown>, message: string) {
  const waiting = held.get(ws) ?? new Map<string, string>()
  waiting.delete(typeOf(message))
  waiting.set(typeOf(message), message)
  held.set(ws, waiting)
}

/**
 * Sends a message to a client; one that is behind (its buffer at the limit)
 * gets the newest message of each type once it drains (sendHeldMessages), so
 * it catches up on the current state instead of every step it missed.
 */
export function sendToClient(ws: ServerWebSocket<unknown>, message: string) {
  if (held.has(ws)) {
    hold(ws, message)
    return
  }
  // 0: dropped (the buffer is full, or the socket closed)
  if (ws.send(message) === 0) hold(ws, message)
}

/** A client's buffer drained: what it missed goes now, newest per type. */
export function sendHeldMessages(ws: ServerWebSocket<unknown>) {
  const waiting = held.get(ws)
  if (!waiting) return
  held.delete(ws)
  for (const message of waiting.values()) sendToClient(ws, message)
}
