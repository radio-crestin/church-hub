import { chatMemberIds } from './chatMemberIds'
import { rotateChatKey } from './rotateChatKey'

/**
 * After a change to users, roles or permissions: a new generation when a
 * user of `before` (chatMemberIds, read before the change) may no longer
 * hold the keys (lost `chat.use`, deactivated, deleted), so their devices
 * never receive it. True when it rotated.
 */
export function rotateChatKeyIfMemberLeft(before: Set<number>): boolean {
  const now = chatMemberIds()
  if ([...before].every((id) => now.has(id))) return false
  rotateChatKey()
  return true
}
