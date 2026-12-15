import { chatRequest } from './chatRequest'
import type { ChatRoom } from '../types'

/** The rooms, counting what is unread after `marks` (`<room>:<message>,…`). */
export const fetchChatRooms = (marks: string) =>
  chatRequest<ChatRoom[]>(
    'GET',
    `/api/chat/rooms${marks ? `?${new URLSearchParams({ read: marks })}` : ''}`,
    200,
  )
