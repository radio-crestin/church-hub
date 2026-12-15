import { useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { useCanUseChat } from './useCanUseChat'
import { useChatIdentity } from './useChatIdentity'
import { CHAT_ROOMS_QUERY_KEY } from '../constants'
import { fetchChatRooms } from '../service/fetchChatRooms'
import type { ChatRoom } from '../types'
import {
  chatMarksVersion,
  readChatMarks,
  subscribeChatMarks,
} from '../utils/chatReadMark'
import { isRoomOnScreen } from '../utils/roomsOnScreen'

/** Asked again now and then, in case a `chat_changed` ping was lost. */
const SAFETY_REFETCH_MS = 30_000

/** A room on screen is being read: its count is 0 before the server hears it. */
const withRead = (rooms: ChatRoom[]) =>
  rooms.map((room) => (isRoomOnScreen(room.id) ? { ...room, unread: 0 } : room))

/**
 * Every chat room, oldest first, each with its newest message and what is
 * unread from others, by this device's read marks (asked again when one
 * moves).
 */
export function useChatRooms() {
  const { userKey } = useChatIdentity()
  // Read again when a mark moves: the list then counts from it.
  useSyncExternalStore(subscribeChatMarks, chatMarksVersion)
  const marks = readChatMarks(userKey)
  return useQuery({
    queryKey: [...CHAT_ROOMS_QUERY_KEY, userKey, marks],
    queryFn: () => fetchChatRooms(marks),
    enabled: useCanUseChat(),
    refetchInterval: SAFETY_REFETCH_MS,
    placeholderData: (previous) => previous,
    select: withRead,
  })
}
