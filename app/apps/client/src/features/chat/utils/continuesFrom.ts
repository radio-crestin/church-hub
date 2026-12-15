import type { ChatMessage } from '../types'

/** Messages closer than this from the same sender read as one turn. */
const TURN_MS = 5 * 60 * 1000

/** Whether `message` goes on from `previous`: same sender, a few minutes on. */
export function continuesFrom(
  previous: ChatMessage | undefined,
  message: ChatMessage,
): boolean {
  return (
    previous !== undefined &&
    previous.senderId === message.senderId &&
    previous.guest === message.guest &&
    previous.senderName === message.senderName &&
    message.createdAt - previous.createdAt < TURN_MS
  )
}
