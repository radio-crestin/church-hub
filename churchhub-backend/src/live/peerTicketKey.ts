import { base64urlToBytes } from '../sync/owner/base64url'

/** The Ed25519 PKCS#8 header a 32-byte seed follows. */
const PKCS8_PREFIX = '302e020100300506032b657004220420'
const LABEL = 'live-peer-ticket-v1'

export interface PeerTicketKey {
  privateKey: CryptoKey
  /** The raw 32-byte public key, base64url: what clients verify tickets with. */
  publicKey: string
}

const keys = new Map<string, Promise<PeerTicketKey>>()

async function deriveKey(secret: string): Promise<PeerTicketKey> {
  const hmac = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const seed = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, new TextEncoder().encode(LABEL)))
  const pkcs8 = new Uint8Array(48)
  pkcs8.set(base16(PKCS8_PREFIX))
  pkcs8.set(seed, 16)
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign'])
  const { x } = (await crypto.subtle.exportKey('jwk', privateKey)) as JsonWebKey
  return { privateKey, publicKey: x as string }
}

const base16 = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))

/**
 * The key the backend signs peer tickets with: Ed25519, its seed
 * HMAC-SHA256(SYNC_SECRET, "live-peer-ticket-v1"), so every replica and
 * every restart has the same one, and no key is stored anywhere.
 */
export function peerTicketKey(secret: string): Promise<PeerTicketKey> {
  let key = keys.get(secret)
  if (!key) {
    key = deriveKey(secret)
    keys.set(secret, key)
  }
  return key
}

/** A ticket key as clients get it (base64url), imported to verify with. */
export function importTicketKey(publicKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', base64urlToBytes(publicKey), { name: 'Ed25519' }, false, [
    'verify',
  ])
}
