import { fromBase64Url } from './base64url'
import type { ChatKey } from './types'

/**
 * A chat key as an AES-GCM CryptoKey. Not `extractable`, its bytes can't
 * be read back out of it (a browser keeps it so); a phone keeps its keys
 * extractable, to give them back to a PC that lost them.
 */
export function importChatKey(
  chatKey: ChatKey,
  extractable: boolean,
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    fromBase64Url(chatKey.key),
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  )
}
