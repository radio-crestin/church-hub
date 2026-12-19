import { fromBase64Url, toBase64Url } from './base64url'
import { encryptChatMessage } from './encryptChatMessage'
import type {
  ChatMessageAddress,
  CloudChatPayload,
  SealedCloudChatEntry,
} from './types'

/** Encrypts a payload for the cloud chat log: nonce and ciphertext in one base64url string. */
export async function sealCloudChatEntry(
  payload: CloudChatPayload,
  key: { id: string; cryptoKey: CryptoKey },
  address: ChatMessageAddress,
): Promise<SealedCloudChatEntry> {
  const envelope = await encryptChatMessage(
    JSON.stringify(payload),
    key,
    address,
  )
  const iv = fromBase64Url(envelope.iv)
  const ct = fromBase64Url(envelope.ct)
  const joined = new Uint8Array(iv.length + ct.length)
  joined.set(iv)
  joined.set(ct, iv.length)
  return { keyId: envelope.kid, ciphertext: toBase64Url(joined) }
}
