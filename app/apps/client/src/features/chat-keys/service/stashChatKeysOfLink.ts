import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { PENDING_CHAT_KEYS } from '../constants'

/**
 * Takes the chat keys a pairing or invite link carries in its fragment
 * (`ck`), to keep at the next start (keepStashedChatKeys).
 */
export function stashChatKeysOfLink(link: string): void {
  const fragment = link.split('#')[1]
  const keys = fragment && new URLSearchParams(fragment).get(CHAT_KEY_PARAM)
  if (keys) localStorage.setItem(PENDING_CHAT_KEYS, keys)
}
