import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { PENDING_CHAT_KEYS } from '../constants'

/**
 * Takes the chat keys a pairing or invite link carries in its fragment
 * (`ck`), to keep at the next start (keepStashedChatKeys). True when it
 * had some.
 */
export function stashChatKeysOfLink(link: string): boolean {
  const fragment = link.split('#')[1]
  const keys = fragment && new URLSearchParams(fragment).get(CHAT_KEY_PARAM)
  if (!keys) return false
  localStorage.setItem(PENDING_CHAT_KEYS, keys)
  return true
}
