import type { ServerWebSocket } from 'bun'

import type { WebSocketData } from './index'
import { waitingBytes } from './waitingBytes'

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

/** Past this much waiting for it, a client is behind: about a second of a slow phone's link. */
const BEHIND_BYTES = 16 * 1024

/** What each of these says is all of it, so the newest is enough. */
const WHOLE_STATES = new Set([
  'presentation_state',
  'slide_highlights_updated',
  'verse_loop_timer',
  'song_show',
  'schedule_automation',
  'screen_sizes',
  'moving_background',
  'music_state',
  'translation_state',
])

/** What a client behind on its encrypted link gets once less waits: the newest of each state. */
const statesDue = new WeakMap<ServerWebSocket<unknown>, Map<string, string>>()

/**
 * Keeps a state for later when the client is behind on its encrypted link (a
 * weak Wi-Fi), so it is shown the slide of now, not each one before it.
 */
function keepForLater(ws: ServerWebSocket<WebSocketData>, message: string) {
  const { link } = ws.data
  const type = typeOf(message)
  if (!link || !WHOLE_STATES.has(type)) return false
  const due = statesDue.get(ws)
  if (due) {
    due.delete(type)
    due.set(type, message)
    return true
  }
  if (link.waiting() <= BEHIND_BYTES) return false
  statesDue.set(ws, new Map([[type, message]]))
  // Before the next frame (sendFrame), which waits for the same.
  void link.waitingAtMost(BEHIND_BYTES).then(() => {
    const states = statesDue.get(ws)?.values() ?? []
    statesDue.delete(ws)
    for (const state of states) sendNow(ws, state)
  })
  return true
}

/**
 * Sends a message to a client; one that is behind (its buffer at the limit)
 * gets the newest message of each type once it drains (sendHeldMessages), so
 * it catches up on the current state instead of every step it missed.
 */
export function sendToClient(
  ws: ServerWebSocket<WebSocketData>,
  message: string,
) {
  if (!keepForLater(ws, message)) sendNow(ws, message)
}

function sendNow(ws: ServerWebSocket<unknown>, message: string) {
  if (held.has(ws)) {
    hold(ws, message)
    return
  }
  // 0: dropped (the buffer is full, or the socket closed)
  if (ws.send(message) === 0) hold(ws, message)
}

/**
 * Sends a client what the next one replaces a moment later (meters, a
 * recording's levels, live sound): one that is behind doesn't get it, so the
 * slides it is also sent don't wait behind it.
 */
export function sendFrame(ws: ServerWebSocket<WebSocketData>, frame: string) {
  if (waitingBytes(ws) <= BEHIND_BYTES) sendToClient(ws, frame)
}

/** A client's buffer drained: what it missed goes now, newest per type. */
export function sendHeldMessages(ws: ServerWebSocket<unknown>) {
  const waiting = held.get(ws)
  if (!waiting) return
  held.delete(ws)
  for (const message of waiting.values()) sendNow(ws, message)
}
