import { fromBase64Url, toBase64Url } from './base64url'
import { decryptChatMessage } from './decryptChatMessage'
import type {
  ChatMessageAddress,
  CloudChatPayload,
  SealedCloudChatEntry,
} from './types'

const NONCE_BYTES = 12

function isPayload(value: unknown): value is CloudChatPayload {
  const entry = value as Partial<Record<string, unknown>> | null
  if (!entry || entry.v !== 1 || typeof entry.room !== 'number') return false
  if (typeof entry.sentAt !== 'number') return false
  if (entry.kind === 'clear') return typeof entry.before === 'number'
  return (
    entry.kind === 'message' &&
    typeof entry.text === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.roomName === 'string'
  )
}

/**
 * A cloud chat log entry's payload, decrypted with the key of the
 * generation it names. Throws when it was changed, belongs to another
 * church, key or message, or isn't a payload this version knows.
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
  if (!isPayload(payload)) throw new Error('Unknown cloud chat payload')
  return payload
}
