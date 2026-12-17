import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

/**
 * The `ck` this page's address carries in its fragment, taken out of the
 * address bar and history (the rest of the fragment stays for the pages
 * that read it); null when it has none.
 */
export function takeChatKeyParamOfAddress(): string | null {
  const url = new URL(window.location.href)
  const params = new URLSearchParams(url.hash.slice(1))
  const ck = params.get(CHAT_KEY_PARAM)
  if (ck === null) return null
  params.delete(CHAT_KEY_PARAM)
  url.hash = params.size > 0 ? `#${params}` : ''
  window.history.replaceState(window.history.state, '', url)
  return ck
}
