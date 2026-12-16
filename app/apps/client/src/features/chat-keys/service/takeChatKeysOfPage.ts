import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { keepStashedChatKeys } from './keepStashedChatKeys'
import { stashChatKeysOfLink } from './stashChatKeysOfLink'

/**
 * At start: keeps the chat keys this page's address brought in its fragment
 * (a pairing QR code opened in a browser, an invite), and takes them out of
 * the address bar and history, leaving the rest of the fragment to the
 * pages that read it. Also keeps keys a scan stashed before a reload.
 */
export function takeChatKeysOfPage(): Promise<void> {
  if (stashChatKeysOfLink(window.location.href)) {
    const url = new URL(window.location.href)
    const params = new URLSearchParams(url.hash.slice(1))
    params.delete(CHAT_KEY_PARAM)
    url.hash = params.size > 0 ? `#${params}` : ''
    window.history.replaceState(window.history.state, '', url)
  }
  return keepStashedChatKeys()
}
