import { base64urlToBytes } from './base64urlToBytes'
import { ticketClaims } from './ticketClaims'
import type { PeerClaims } from './types'

const keys = new Map<string, Promise<CryptoKey>>()

function importTicketKey(ticketKey: string): Promise<CryptoKey> {
  let key = keys.get(ticketKey)
  if (!key) {
    key = crypto.subtle.importKey(
      'raw',
      base64urlToBytes(ticketKey),
      { name: 'Ed25519' },
      false,
      ['verify'],
    )
    keys.set(ticketKey, key)
  }
  return key
}

/**
 * A peer's ticket's claims when the backend signed it (Ed25519,
 * `ticketKey`) for this church and the peer the signaling named, and it
 * hasn't expired by `now` (the backend's clock); else null. A ticket that
 * can't be read is no ticket. Mirrors churchhub-backend
 * src/live/verifyPeerTicket.ts.
 */
export async function verifyPeerTicket(
  ticket: unknown,
  ticketKey: string,
  expected: { churchId: string; peerId: string },
  now: number,
): Promise<PeerClaims | null> {
  if (typeof ticket !== 'string') return null
  const [body, signature, extra] = ticket.split('.')
  if (!body || !signature || extra !== undefined) return null
  let valid: boolean
  let claims: PeerClaims
  try {
    valid = await crypto.subtle.verify(
      { name: 'Ed25519' },
      await importTicketKey(ticketKey),
      base64urlToBytes(signature),
      new TextEncoder().encode(body),
    )
    claims = ticketClaims(ticket)
  } catch {
    return null
  }
  const matches =
    claims.v === 1 &&
    claims.churchId === expected.churchId &&
    claims.peerId === expected.peerId &&
    typeof claims.exp === 'number' &&
    claims.exp > now
  return valid && matches ? claims : null
}
