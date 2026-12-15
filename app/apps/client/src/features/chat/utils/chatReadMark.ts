/**
 * The last message this person read, per user, on this device
 * (localStorage): what is newer, from others, is unread. No read receipts:
 * nobody else learns it.
 */
const listeners = new Set<() => void>()

const keyFor = (userKey: string) => `church-hub:chat-read:${userKey}`

export function readChatMark(userKey: string): number | null {
  const stored = localStorage.getItem(keyFor(userKey))
  return stored === null ? null : Number(stored)
}

export function writeChatMark(userKey: string, messageId: number): void {
  if ((readChatMark(userKey) ?? 0) >= messageId) return
  localStorage.setItem(keyFor(userKey), String(messageId))
  for (const listener of listeners) listener()
}

/** Calls back when a mark changes, here or in another window. */
export function subscribeChatMark(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
