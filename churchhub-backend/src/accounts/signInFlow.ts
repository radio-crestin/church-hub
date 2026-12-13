import { base64urlToBytes, bytesToBase64url } from '../sync/owner/base64url'
import { stateCipherKey } from '../sync/state/stateCipherKey'
import type { AccountProvider } from './Accounts'

const INFO = 'church-hub-sign-in-flow-v1'
const IV_BYTES = 12

/** A sign-in left unfinished this long is refused. */
export const SIGN_IN_MAX_AGE_MS = 10 * 60 * 1000

/**
 * What a sign-in carries from its start to its finish (/sync/auth/start →
 * the provider → /sync/auth/finish), sealed in both addresses.
 */
export interface SignInFlow {
  /** Who signs the person in. */
  provider: AccountProvider
  /** The client's page (the PC's local callback, or a web page) the answer goes to. */
  returnUrl: string
  /** The client's own nonce, handed back so it accepts only its own sign-in. */
  nonce: string
  /**
   * base64url SHA-256 of the PC's backup verifier, when the PC asked for a
   * cloud backup grant along with the ticket (one Church Hub Cloud sign-in).
   */
  backupChallenge?: string
  /**
   * The account a deletion is confirmed for (startAccountDeletion): the
   * sign-in must be this same account's, and finishing it deletes the
   * account instead of answering with tickets.
   */
  deleteSubject?: string
  createdAt: number
}

/**
 * Seals the flow with AES-GCM (a key derived from SYNC_SECRET): the
 * provider and the browser see only ciphertext, so the return address
 * can't be swapped.
 */
export async function sealSignInFlow(flow: SignInFlow, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await stateCipherKey(secret, INFO),
    new TextEncoder().encode(JSON.stringify(flow))
  )
  const bytes = new Uint8Array(IV_BYTES + sealed.byteLength)
  bytes.set(iv)
  bytes.set(new Uint8Array(sealed), IV_BYTES)
  return bytesToBase64url(bytes)
}

/** Whether the flow is older than a sign-in may take. */
export const isExpired = (flow: SignInFlow): boolean =>
  Date.now() - flow.createdAt > SIGN_IN_MAX_AGE_MS

/** The flow back, or null when it was tampered with. */
export async function openSignInFlow(value: string, secret: string): Promise<SignInFlow | null> {
  try {
    const bytes = base64urlToBytes(value)
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, IV_BYTES) },
      await stateCipherKey(secret, INFO),
      bytes.slice(IV_BYTES)
    )
    return JSON.parse(new TextDecoder().decode(plain)) as SignInFlow
  } catch {
    return null
  }
}
