import { hashToken } from '../hashToken'
import { base64urlToBytes, bytesToBase64url } from '../owner/base64url'
import type { OwnerIdentity } from '../owner/OwnerIdentity'
import type { SyncStore } from '../state/ChurchState'
import { stateCipherKey } from '../state/stateCipherKey'

const INFO = 'church-hub-account-v1'
const IV_BYTES = 12

/**
 * The one thing kept of an Apple account between its sign-ins, sealed
 * (AES-GCM, a key derived from SYNC_SECRET) at
 * `sync-accounts/<hmac(subject)>`: its email, for Apple's notifications,
 * which name the account by its `sub` alone, to find what the email
 * opens. Deleted with the account.
 */
async function recordKey(store: SyncStore, subject: string): Promise<string> {
  return `sync-accounts/${await hashToken(`account:${subject}`, store.secret)}`
}

/** Keeps (or refreshes) the account's email. */
export async function rememberAccount(store: SyncStore, account: OwnerIdentity): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await stateCipherKey(store.secret, INFO),
    new TextEncoder().encode(JSON.stringify({ email: account.email }))
  )
  const bytes = new Uint8Array(IV_BYTES + sealed.byteLength)
  bytes.set(iv)
  bytes.set(new Uint8Array(sealed), IV_BYTES)
  await store.states.put(
    await recordKey(store, account.subject),
    new TextEncoder().encode(bytesToBase64url(bytes)),
    { contentType: 'text/plain', cacheControl: 'no-store' }
  )
}

/** The account as it was last remembered; null when it never was (or is deleted). */
export async function readAccount(
  store: SyncStore,
  subject: string
): Promise<OwnerIdentity | null> {
  const found = await store.states.get(await recordKey(store, subject))
  if (!found) return null
  const bytes = base64urlToBytes(new TextDecoder().decode(found.bytes))
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, IV_BYTES) },
    await stateCipherKey(store.secret, INFO),
    bytes.slice(IV_BYTES)
  )
  const { email } = JSON.parse(new TextDecoder().decode(plain)) as { email: string }
  return { subject, email }
}

export async function forgetAccount(store: SyncStore, subject: string): Promise<void> {
  await store.states.delete(await recordKey(store, subject))
}
