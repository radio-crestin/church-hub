import { gzipJson } from '../gzipJson'
import { stateCipherKey } from './stateCipherKey'

/** The random IV every sealed object starts with. */
export const IV_BYTES = 12

/**
 * `value` as JSON, gzipped then sealed with AES-256-GCM under the key
 * derived from `secret` for `info` (stateCipherKey): a random IV, then the
 * ciphertext. `boundTo` (a church id) is bound as associated data, so one
 * church's object can't be passed off as another's.
 */
export async function sealJson(
  value: unknown,
  boundTo: string,
  secret: string,
  info: string
): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(boundTo) },
    await stateCipherKey(secret, info),
    await gzipJson(value)
  )
  const bytes = new Uint8Array(IV_BYTES + sealed.byteLength)
  bytes.set(iv)
  bytes.set(new Uint8Array(sealed), IV_BYTES)
  return bytes
}
