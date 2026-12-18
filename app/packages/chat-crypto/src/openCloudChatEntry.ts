import { fromBase64Url, toBase64Url } from './base64url'
import { decryptChatMessage } from './decryptChatMessage'
import { isCloudChatPayload } from './isCloudChatPayload'
import type {
  ChatMessageAddress,
  CloudChatPayload,
  SealedCloudChatEntry,
} from './types'

const NONCE_BYTES = 12

/**
 * A cloud chat log entry's payload, decrypted with the key of the
 * generation it names. Throws when it was changed, belongs to another
 * church, key or message, or isn't a payload this version takes
 * (isCloudChatPayload).
 */
export async function openCloudChatEntry(
  entry: SealedCloudChatEntry,
  cryptoKey: CryptoKey,
  address: ChatMessageAddress,
): Promise<CloudChatPayload> {
  const joined = fromBase64Url(entry.ciphertext)
  const text = await decryptChatMessage(
    {
      v: 1,
      kid: entry.keyId,
      iv: toBase64Url(joined.subarray(0, NONCE_BYTES)),
      ct: toBase64Url(joined.subarray(NONCE_BYTES)),
    },
    cryptoKey,
    address,
  )
  // A parse error quotes the text: never into a log.
  const payload: unknown = (() => {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  })()
  if (!isCloudChatPayload(payload))
    throw new Error('Unknown cloud chat payload')
  return payload
}
