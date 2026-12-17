import { toBase64Url } from './base64url'
import type { ChatKey } from './types'

/** An extractable CryptoKey back as a chat key; throws for a non-extractable one. */
export async function exportChatKey(
  id: string,
  cryptoKey: CryptoKey,
): Promise<ChatKey> {
  const raw = await crypto.subtle.exportKey('raw', cryptoKey)
  return { id, key: toBase64Url(new Uint8Array(raw)) }
}
