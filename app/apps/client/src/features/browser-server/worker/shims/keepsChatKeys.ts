/**
 * `service/chat-keys/keepsChatKeys.ts` in the browser build: only the church
 * PC keeps the chat key. A browser's own server never makes one, so its
 * links carry none and /api/chat/keys answers 404 there.
 */
export function keepsChatKeys(): boolean {
  return false
}
