import { chatRequest } from './chatRequest'
import type { ChatRoom } from '../types'

export const fetchChatRooms = () =>
  chatRequest<ChatRoom[]>('GET', '/api/chat/rooms', 200)
