import { isMobile, isTauri } from '~/config'

/**
 * Whether this page keeps and uses chat keys of its own: WebCrypto exists
 * only in a secure context. The phone app, the web app (https) and a
 * browser on a secure address do; a browser opening the PC's address on
 * the church Wi-Fi (plain http) can't. The PC's own window keeps none
 * either: its server holds the ring sealed, and the window reads the keys
 * from it (GET /api/chat/keys) rather than keep a second, unsealed copy.
 */
export function canKeepChatKeys(): boolean {
  if (isTauri() && !isMobile()) return false
  return window.isSecureContext && globalThis.crypto?.subtle !== undefined
}
