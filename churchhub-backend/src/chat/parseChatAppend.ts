import { SyncError } from '../sync/SyncError'
import type { ChatAppend } from './appendChatMessage'
import { CHAT_CIPHERTEXT_MAX_BYTES, CHAT_ID_PATTERN, CHAT_KEY_ID_PATTERN } from './constants'

const BASE64URL = /^[A-Za-z0-9_-]+$/

const invalid = (message: string) => new SyncError(400, 'invalid_request', message)

/** An append's body `{ messageId, keyId, ciphertext }`: 400 invalid_request, or 413 past 4 KiB. */
export function parseChatAppend(body: unknown): ChatAppend {
  const { messageId, keyId, ciphertext } = (body ?? {}) as Record<string, unknown>
  if (typeof messageId !== 'string' || !CHAT_ID_PATTERN.test(messageId)) {
    throw invalid('messageId must be 8 to 64 base64url characters')
  }
  if (typeof keyId !== 'string' || !CHAT_KEY_ID_PATTERN.test(keyId)) {
    throw invalid('keyId must be 1 to 64 letters, digits, dots, dashes or underscores')
  }
  // A length of 1 more than a multiple of 4 decodes to nothing whole.
  if (typeof ciphertext !== 'string' || !BASE64URL.test(ciphertext) || ciphertext.length % 4 === 1) {
    throw invalid('ciphertext must be base64url, without padding')
  }
  if (Math.floor((ciphertext.length * 3) / 4) > CHAT_CIPHERTEXT_MAX_BYTES) {
    throw new SyncError(413, 'too_large', 'A message is at most 4 KiB of ciphertext')
  }
  return { messageId, keyId, ciphertext }
}
