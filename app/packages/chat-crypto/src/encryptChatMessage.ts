import { toBase64Url } from './base64url'
import { chatAdditionalData } from './chatAdditionalData'
import type { ChatEnvelope, ChatMessageAddress } from './types'

/**
 * Encrypts a message's text (AES-GCM 256, a fresh 12-byte nonce) with the
 * key generation `keyId`, bound to its church and its id.
 */
export async function encryptChatMessage(
  text: string,
  key: { id: string; cryptoKey: CryptoKey },
  address: ChatMessageAddress,
): Promise<ChatEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: chatAdditionalData(address, key.id),
    },
    key.cryptoKey,
    new TextEncoder().encode(text),
  )
  return {
    v: 1,
    kid: key.id,
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ciphertext)),
  }
}
