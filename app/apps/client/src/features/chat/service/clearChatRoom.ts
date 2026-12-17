import { chatRequest } from './chatRequest'

/** Deletes every message of a room, for everyone. */
export const clearChatRoom = (roomId: number) =>
  chatRequest('DELETE', `/api/chat/rooms/${roomId}/messages`, 200)
