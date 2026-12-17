import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

/** A link without the chat keys in its fragment (`ck`), to keep or log. */
export function withoutChatKeys(link: string): string {
  const at = link.indexOf('#')
  if (at < 0) return link
  const params = new URLSearchParams(link.slice(at + 1))
  if (!params.has(CHAT_KEY_PARAM)) return link
  params.delete(CHAT_KEY_PARAM)
  return link.slice(0, at) + (params.size > 0 ? `#${params}` : '')
}
