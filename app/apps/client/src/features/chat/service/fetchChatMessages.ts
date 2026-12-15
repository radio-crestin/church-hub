import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { ChatMessagePage } from '../types'

/** A room's messages after `afterId` (all when 0), oldest first. */
export async function fetchChatMessages(
  roomId: number,
  afterId: number,
): Promise<ChatMessagePage> {
  const { status, body } = await fetchJsonWithStatus<ChatMessagePage>(
    `/api/chat/rooms/${roomId}/messages?after=${afterId}`,
  )
  if (status !== 200) throw new Error(`Messages not loaded (HTTP ${status})`)
  return body
}
