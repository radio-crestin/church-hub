import { chatKeyFragment } from '@church-hub/chat-crypto'

import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'

/**
 * The `ck` value a personal invite or a pairing link carries in its
 * fragment (never sent to a server): every generation, the current one
 * last. Null on a server that keeps no chat key. Public links never get it.
 */
export function chatKeyParam(churchId: string | null): string | null {
  if (!keepsChatKeys()) return null
  const ring = ensureChatKeyRing()
  return chatKeyFragment({
    churchId,
    current: ring.at(-1)?.id ?? '',
    keys: ring.map(({ id, key }) => ({ id, key })),
  })
}
