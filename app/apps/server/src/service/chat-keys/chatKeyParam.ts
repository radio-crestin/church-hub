import { chatKeyFragment } from '@church-hub/chat-crypto'

import { ensureChatKeyRing } from './ensureChatKeyRing'
import { isChatMember } from './isChatMember'
import { keepsChatKeys } from './keepsChatKeys'
import { getUserById } from '../users'

/**
 * The `ck` value a personal invite for `userId` carries in its fragment
 * (never sent to a server): every generation, the current one last. Null
 * for a user who may not hold the keys (isChatMember), and on a server
 * that keeps no chat key. Public links never get it; a pairing code gets
 * the current one alone (pairingChatKeyParam).
 */
export function chatKeyParam(
  churchId: string | null,
  userId: number,
): string | null {
  if (!keepsChatKeys()) return null
  const user = getUserById(userId)
  if (!user || !isChatMember(user)) return null
  const ring = ensureChatKeyRing()
  return chatKeyFragment({
    churchId,
    current: ring.at(-1)?.id ?? '',
    keys: ring.map(({ id, key }) => ({ id, key })),
  })
}
