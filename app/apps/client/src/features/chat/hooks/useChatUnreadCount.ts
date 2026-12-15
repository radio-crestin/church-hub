import { useChatIdentity } from './useChatIdentity'
import { useChatMessages } from './useChatMessages'
import { useChatReadMarks } from './useChatReadMarks'
import { useCurrentChatRoom } from './useCurrentChatRoom'
import type { ChatRoom } from '../types'
import { countUnread, isUnread } from '../utils/countUnread'

/** Whether a room's newest message, from someone else, is unread. */
export function useRoomHasUnread() {
  const { isMine } = useChatIdentity()
  const markOf = useChatReadMarks()
  return (room: ChatRoom) =>
    room.last !== null &&
    !isMine(room.last) &&
    isUnread(room.last, markOf(room.id))
}

/**
 * What this person hasn't seen yet: the open room's new messages from
 * others, and one for every other room with something new.
 */
export function useChatUnreadCount(): number {
  const { rooms, room } = useCurrentChatRoom()
  const { data: messages = [] } = useChatMessages(room?.id)
  const { isMine } = useChatIdentity()
  const markOf = useChatReadMarks()
  const hasUnread = useRoomHasUnread()
  if (!room) return 0
  const here = countUnread(messages, markOf(room.id), isMine)
  const elsewhere = rooms.filter(
    (other) => other.id !== room.id && hasUnread(other),
  ).length
  return here + elsewhere
}
