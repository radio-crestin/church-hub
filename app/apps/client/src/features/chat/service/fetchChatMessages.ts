import { fetcher } from '~/utils/fetcher'
import type { ChatMessage } from '../types'

/** The messages after `afterId` (all when 0), oldest first. */
export async function fetchChatMessages(
  afterId: number,
): Promise<ChatMessage[]> {
  const response = await fetcher<{ data?: ChatMessage[]; error?: string }>(
    `/api/chat/messages?after=${afterId}`,
  )
  if (!response.data)
    throw new Error(response.error ?? 'Could not load messages')
  return response.data
}
