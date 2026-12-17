import { withProposals } from './withProposals'
import { CHAT_LIST_LIMIT } from '../constants'
import type { ChatMessage, ChatMessagePage } from '../types'

/**
 * What was held and a fresh page as one list, each message once, oldest
 * first, the newest 200; without those from before the room's oldest one
 * (cleared, or past the 30 days). A page read from the server brings every
 * card's proposal as it stands now.
 */
export function mergeMessages(
  known: ChatMessage[],
  { data, oldestId, proposals, programProposals }: ChatMessagePage,
): ChatMessage[] {
  const byId = new Map(known.map((message) => [message.id, message]))
  for (const message of data) byId.set(message.id, message)
  const merged = [...byId.values()]
    .filter((message) => oldestId !== null && message.id >= oldestId)
    .sort((a, b) => a.id - b.id)
    .slice(-CHAT_LIST_LIMIT)
  return proposals ? withProposals(merged, proposals, programProposals) : merged
}
