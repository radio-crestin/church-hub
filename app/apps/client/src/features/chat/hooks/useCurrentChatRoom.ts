import { useSyncExternalStore } from 'react'

import { useChatRooms } from './useChatRooms'
import {
  readChatRoomChoice,
  subscribeChatRoomChoice,
  writeChatRoomChoice,
} from '../utils/chatRoomChoice'

/**
 * The rooms, and the one open on this device: the last one chosen while it
 * exists, else the first.
 */
export function useCurrentChatRoom() {
  const { data: rooms = [], isError } = useChatRooms()
  const chosen = useSyncExternalStore(
    subscribeChatRoomChoice,
    readChatRoomChoice,
  )
  const room = rooms.find((candidate) => candidate.id === chosen) ?? rooms[0]
  return { rooms, room, isError, selectRoom: writeChatRoomChoice }
}
