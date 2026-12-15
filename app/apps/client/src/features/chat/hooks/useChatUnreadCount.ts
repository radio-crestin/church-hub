import { useChatRooms } from './useChatRooms'

/** Messages from others this person hasn't read yet, in every room. */
export function useChatUnreadCount(): number {
  const { data: rooms = [] } = useChatRooms()
  return rooms.reduce((total, room) => total + room.unread, 0)
}
