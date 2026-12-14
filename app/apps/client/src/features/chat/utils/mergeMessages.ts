import { CHAT_LIST_LIMIT } from '../constants'
import type { ChatMessage } from '../types'

/** Both lists as one, each message once, oldest first, the newest 200. */
export function mergeMessages(
  known: ChatMessage[],
  fresh: ChatMessage[],
): ChatMessage[] {
  const byId = new Map(known.map((message) => [message.id, message]))
  for (const message of fresh) byId.set(message.id, message)
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_LIST_LIMIT)
}
