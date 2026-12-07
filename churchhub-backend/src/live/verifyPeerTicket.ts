import { base64urlToBytes, fromBase64url } from '../sync/owner/base64url'
import { importTicketKey } from './peerTicketKey'
import type { PeerTicketClaims } from './types'

/**
 * A ticket's claims when the backend signed it (`ticketKey`) for this
 * church and this signaling peer, and it has not expired; else null. What
 * each mesh peer checks before it trusts another (the reference the
 * clients follow).
 */
export async function verifyPeerTicket(
  ticket: string,
  ticketKey: string,
  expected: { churchId: string; peerId: string },
  now = Date.now()
): Promise<PeerTicketClaims | null> {
  const [body, signature, extra] = ticket.split('.')
  if (!body || !signature || extra !== undefined) return null
  let valid = false
  let claims: PeerTicketClaims
  try {
    valid = await crypto.subtle.verify(
      'Ed25519',
      await importTicketKey(ticketKey),
      base64urlToBytes(signature),
      new TextEncoder().encode(body)
    )
    claims = JSON.parse(fromBase64url(body)) as PeerTicketClaims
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
