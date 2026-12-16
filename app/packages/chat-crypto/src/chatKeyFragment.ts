import type { ChatKeyBundle } from './types'

/** The fragment parameter that carries the chat keys (chatKeyFragment). */
export const CHAT_KEY_PARAM = 'ck'

/**
 * The `ck` value a pairing QR code or a personal invite carries in its
 * fragment (after `#`, which no server receives): the church's id, then
 * each key generation as `<id>.<key>`, oldest first and the current one
 * last, all joined by `~`. Every character is URL-safe, so it stays short.
 */
export function chatKeyFragment(bundle: ChatKeyBundle): string {
  const current = bundle.keys.find((key) => key.id === bundle.current)
  if (!current) throw new Error('The current chat key is missing')
  const ordered = [...bundle.keys.filter((key) => key !== current), current]
  return [
    bundle.churchId ?? '',
    ...ordered.map((key) => `${key.id}.${key.key}`),
  ].join('~')
}
