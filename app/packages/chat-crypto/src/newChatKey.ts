import { toBase64Url } from './base64url'
import type { ChatKey } from './types'

/** A new key generation: 256 random bits under a random 12-character id. */
export function newChatKey(): ChatKey {
  const id = crypto.getRandomValues(new Uint8Array(9))
  const key = crypto.getRandomValues(new Uint8Array(32))
  return { id: toBase64Url(id), key: toBase64Url(key) }
}
