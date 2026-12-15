/**
 * The last message this person read in each room, per user, on this device
 * (localStorage): what is newer, from others, is unread. No read receipts:
 * nobody else learns it.
 */
const listeners = new Set<() => void>()
/** Moves on with every mark written, here or in another window. */
let version = 0

const keyFor = (userKey: string, roomId: number) =>
  `church-hub:chat-read:${userKey}:${roomId}`

export function readChatMark(userKey: string, roomId: number): number | null {
  const stored = localStorage.getItem(keyFor(userKey, roomId))
  return stored === null ? null : Number(stored)
}

function changed() {
  version += 1
  for (const listener of listeners) listener()
}

export function writeChatMark(
  userKey: string,
  roomId: number,
  messageId: number,
): void {
  if ((readChatMark(userKey, roomId) ?? 0) >= messageId) return
  localStorage.setItem(keyFor(userKey, roomId), String(messageId))
  changed()
}

/** Every room's mark of a user, as the rooms list asks (`<room>:<message>,…`). */
export function readChatMarks(userKey: string): string {
  const prefix = keyFor(userKey, 0).slice(0, -1)
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => `${key.slice(prefix.length)}:${localStorage.getItem(key)}`)
    .filter((pair) => /^\d+:\d+$/.test(pair))
    .join(',')
}

/** The marks' version, for useSyncExternalStore. */
export const chatMarksVersion = () => version

/** Calls back when a mark changes, here or in another window. */
export function subscribeChatMarks(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener('storage', changed)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', changed)
  }
}
