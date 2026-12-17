import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { canKeepChatKeys } from './canKeepChatKeys'
import { PENDING_CHAT_KEYS } from '../constants'

/**
 * Takes the chat keys a scanned pairing code carries in its fragment
 * (`ck`), with the user token it signs in with, for the next start
 * (takeChatKeysOfPage): they are kept only once the server accepts that
 * token. A code without a token, or a device that keeps no keys, leaves
 * nothing; a stash of an earlier code is dropped.
 */
export function stashChatKeysOfLink(link: string, token: string | null): void {
  localStorage.removeItem(PENDING_CHAT_KEYS)
  const fragment = link.split('#')[1]
  const ck = fragment && new URLSearchParams(fragment).get(CHAT_KEY_PARAM)
  if (!ck || !token || !canKeepChatKeys()) return
  localStorage.setItem(PENDING_CHAT_KEYS, JSON.stringify({ ck, token }))
}
