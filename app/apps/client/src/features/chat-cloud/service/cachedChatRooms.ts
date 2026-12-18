import type { ChatRoom } from '~/features/chat/types'

const keyOf = (churchId: string) => `church-hub:chat-rooms:${churchId}`

/** The rooms as the PC last listed them, so they show with the PC off. */
export function readCachedChatRooms(
  churchId: string,
): { id: number; name: string }[] {
  const stored = localStorage.getItem(keyOf(churchId))
  return stored ? (JSON.parse(stored) as { id: number; name: string }[]) : []
}

/** Keeps the PC's rooms (their ids and names only). */
export function upsertCachedChatRooms(
  churchId: string,
  rooms: ChatRoom[],
): void {
  localStorage.setItem(
    keyOf(churchId),
    JSON.stringify(rooms.map(({ id, name }) => ({ id, name }))),
  )
}
