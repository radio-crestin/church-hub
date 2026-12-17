import { chatRequest } from './chatRequest'
import type { ChatRoom } from '../types'

/** Makes a room (no id) or renames one. */
export const saveChatRoom = ({ id, name }: { id?: number; name: string }) =>
  id === undefined
    ? chatRequest<ChatRoom>('POST', '/api/chat/rooms', 201, { name })
    : chatRequest<ChatRoom>('PATCH', `/api/chat/rooms/${id}`, 200, { name })
