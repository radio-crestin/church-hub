import { chatKeyFragment } from '@church-hub/chat-crypto'

import { ensureChatKeyRing } from './ensureChatKeyRing'
import { isChatMember } from './isChatMember'
import { keepsChatKeys } from './keepsChatKeys'
import { getUserById } from '../users'

/**
 * The `ck` value a personal invite or a pairing link for `userId` carries
 * in its fragment (never sent to a server): every generation, the current
 * one last, or the current one alone (`currentOnly`, a QR code easy to
 * scan). Null for a user who may not hold the keys (isChatMember), and on
 * a server that keeps no chat key. Public links never get it.
 */
export function chatKeyParam(
  churchId: string | null,
  userId: number,
  currentOnly = false,
): string | null {
  if (!keepsChatKeys()) return null
  const user = getUserById(userId)
  if (!user || !isChatMember(user)) return null
  const ring = ensureChatKeyRing()
  const keys = currentOnly ? ring.slice(-1) : ring
  return chatKeyFragment({
    churchId,
    current: ring.at(-1)?.id ?? '',
    keys: keys.map(({ id, key }) => ({ id, key })),
  })
}
