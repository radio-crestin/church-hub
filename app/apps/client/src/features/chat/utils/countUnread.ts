/** Without a mark yet (a new device), only the last 12 hours count. */
const FRESH_MS = 12 * 60 * 60 * 1000

interface Sent {
  id: number
  createdAt: number
}

/** Whether `message`, not this person's own, is after the read mark. */
export function isUnread(
  message: Sent,
  mark: number | null,
  now = Date.now(),
): boolean {
  return mark === null ? message.createdAt > now - FRESH_MS : message.id > mark
}

/** Messages from others after the read mark. */
export function countUnread<T extends Sent>(
  messages: T[],
  mark: number | null,
  isMine: (message: T) => boolean,
  now = Date.now(),
): number {
  return messages.filter(
    (message) => !isMine(message) && isUnread(message, mark, now),
  ).length
}
