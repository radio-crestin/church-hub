/**
 * Whether this page can keep and use chat keys: WebCrypto exists only in a
 * secure context. The phone and desktop apps, the web app (https) and the
 * PC's own window (localhost) are; a browser opening the PC's address on
 * the church Wi-Fi (plain http) is not, and keeps none.
 */
export function canKeepChatKeys(): boolean {
  return window.isSecureContext && globalThis.crypto?.subtle !== undefined
}
