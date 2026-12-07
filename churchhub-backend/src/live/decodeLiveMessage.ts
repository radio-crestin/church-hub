import type { LiveMessage } from './types'

/** What a stream sends as the event's data for each hub message. */
function eventData(message: LiveMessage): unknown {
  switch (message.type) {
    case 'state':
      return message.change
    case 'lease':
      return { lease: message.lease }
    case 'changes':
      return message.changes
    case 'peer-join':
      return message.peer
    case 'peer-leave':
      return { peerId: message.peerId }
    case 'signal':
      return { from: message.from, data: message.data }
  }
}

let last: { raw: string; message: LiveMessage; data: string } | null = null

/**
 * A hub message, parsed, with its event's data serialized: once per
 * message, however many streams it goes to (the hub hands each listener
 * the same message in turn, so the last one decoded is reused).
 */
export function decodeLiveMessage(raw: string): { message: LiveMessage; data: string } {
  if (last?.raw !== raw) {
    const message = JSON.parse(raw) as LiveMessage
    last = { raw, message, data: JSON.stringify(eventData(message)) }
  }
  return last
}
