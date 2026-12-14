import type { ChatMessage } from '../types'

/** Without a mark yet (a new device), only the last 12 hours count. */
const FRESH_MS = 12 * 60 * 60 * 1000

/** Messages from others after the read mark. */
export function countUnread(
  messages: ChatMessage[],
  mark: number | null,
  isMine: (message: ChatMessage) => boolean,
  now = Date.now(),
): number {
  return messages.filter(
    (message) =>
      !isMine(message) &&
      (mark === null ? message.createdAt > now - FRESH_MS : message.id > mark),
  ).length
}
