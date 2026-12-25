import { sendCloudChatMessage, usesCloudChat } from '~/features/chat-cloud'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { ChatMessage } from '../types'
import { chatDeviceId } from '../utils/chatDeviceId'

/** Why a message wasn't sent: too many too fast, or anything else. */
export class ChatSendError extends Error {
  constructor(readonly reason: 'tooFast' | 'failed') {
    super(`Message not sent: ${reason}`)
  }
}

/** Throws ChatSendError('tooFast') on a 429, ChatSendError('failed') on anything else. */
export function toChatMessage(status: number, body: { data?: ChatMessage }) {
  if (status === 429) throw new ChatSendError('tooFast')
  if (status !== 201 || !body.data) throw new ChatSendError('failed')
  return body.data
}

export async function sendChatMessage(
  roomId: number,
  text: string,
): Promise<ChatMessage> {
  if (usesCloudChat()) return sendCloudChatMessage(roomId, text)
  const { status, body } = await fetchJsonWithStatus<{ data?: ChatMessage }>(
    `/api/chat/rooms/${roomId}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, device: chatDeviceId() }),
    },
  )
  return toChatMessage(status, body)
}
