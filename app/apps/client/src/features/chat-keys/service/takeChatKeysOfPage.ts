import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { canKeepChatKeys } from './canKeepChatKeys'
import { keepStashedChatKeys } from './keepStashedChatKeys'
import { stashChatKeysOfLink } from './stashChatKeysOfLink'

/**
 * At start: keeps the chat keys this page's address brought in its fragment
 * (a pairing QR code opened in a browser, an invite), and takes them out of
 * the address bar and history, leaving the rest of the fragment to the
 * pages that read it. Also keeps keys a scan stashed before a reload. A
 * page that can't use them (canKeepChatKeys) only takes them out.
 */
export async function takeChatKeysOfPage(): Promise<void> {
  const url = new URL(window.location.href)
  const params = new URLSearchParams(url.hash.slice(1))
  if (!params.has(CHAT_KEY_PARAM)) return keepStashedChatKeys()
  if (canKeepChatKeys()) stashChatKeysOfLink(url.href)
  params.delete(CHAT_KEY_PARAM)
  url.hash = params.size > 0 ? `#${params}` : ''
  window.history.replaceState(window.history.state, '', url)
  return keepStashedChatKeys()
}
