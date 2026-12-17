import { chatRequest } from './chatRequest'

/** Deletes a room with its messages and guest links. */
export const deleteChatRoom = (roomId: number) =>
  chatRequest('DELETE', `/api/chat/rooms/${roomId}`, 200)
