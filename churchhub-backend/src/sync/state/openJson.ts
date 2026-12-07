import { gunzipJson } from '../gzipJson'
import { IV_BYTES } from './sealJson'
import { stateCipherKey } from './stateCipherKey'

/** The reverse of sealJson; throws if the bytes were tampered with. */
export async function openJson<T>(
  bytes: ArrayBuffer,
  boundTo: string,
  secret: string,
  info: string
): Promise<T> {
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(bytes, 0, IV_BYTES),
      additionalData: new TextEncoder().encode(boundTo),
    },
    await stateCipherKey(secret, info),
    new Uint8Array(bytes, IV_BYTES)
  )
  return gunzipJson<T>(plain)
}
