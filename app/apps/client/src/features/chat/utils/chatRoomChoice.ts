/**
 * The room this device last opened (localStorage), shared by the Messages
 * page and the notifications that open a room.
 */
const KEY = 'church-hub:chat-room'
const listeners = new Set<() => void>()

export function readChatRoomChoice(): number | null {
  const stored = localStorage.getItem(KEY)
  return stored === null ? null : Number(stored)
}

export function writeChatRoomChoice(roomId: number): void {
  localStorage.setItem(KEY, String(roomId))
  for (const listener of listeners) listener()
}

/** Calls back when the choice changes, here or in another window. */
export function subscribeChatRoomChoice(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
