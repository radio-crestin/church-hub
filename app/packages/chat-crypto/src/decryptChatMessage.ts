import { fromBase64Url } from './base64url'
import { chatAdditionalData } from './chatAdditionalData'
import type { ChatEnvelope, ChatMessageAddress } from './types'

/**
 * A message's text, from its envelope and the key of the generation it
 * names (`envelope.kid`). Throws when the envelope was changed, or belongs
 * to another church, key or message.
 */
export async function decryptChatMessage(
  envelope: ChatEnvelope,
  cryptoKey: CryptoKey,
  address: ChatMessageAddress,
): Promise<string> {
  if (envelope.v !== 1) throw new Error(`Unknown envelope v${envelope.v}`)
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromBase64Url(envelope.iv),
      additionalData: chatAdditionalData(address, envelope.kid),
    },
    cryptoKey,
    fromBase64Url(envelope.ct),
  )
  return new TextDecoder().decode(plain)
}
