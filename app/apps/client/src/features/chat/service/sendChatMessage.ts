import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { ChatMessage } from '../types'

/** Why a message wasn't sent: too many too fast, or anything else. */
export class ChatSendError extends Error {
  constructor(readonly reason: 'tooFast' | 'failed') {
    super(`Message not sent: ${reason}`)
  }
}

export async function sendChatMessage(text: string): Promise<ChatMessage> {
  const { status, body } = await fetchJsonWithStatus<{ data?: ChatMessage }>(
    '/api/chat/messages',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    },
  )
  if (status === 429) throw new ChatSendError('tooFast')
  if (!body.data) throw new ChatSendError('failed')
  return body.data
}
