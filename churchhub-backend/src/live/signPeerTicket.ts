import { bytesToBase64url, toBase64url } from '../sync/owner/base64url'
import { PEER_TICKET_TTL_MS } from './constants'
import { peerTicketKey } from './peerTicketKey'
import { publicPeer } from './publicPeer'
import type { MeshPeerRecord, PeerInfo, PeerTicketClaims } from './types'

/**
 * A mesh peer's ticket, which it shows the peers it connects to:
 * base64url(JSON claims) + "." + base64url(Ed25519 signature over the
 * ASCII of the first part). It says which church and stream the backend
 * checked, whether it is the church PC and whether its user may control;
 * never who it is. It lasts 10 min.
 */
export async function signPeerTicket(
  secret: string,
  churchId: string,
  peer: PeerInfo | MeshPeerRecord,
  now = Date.now()
): Promise<string> {
  const claims: PeerTicketClaims = { v: 1, churchId, ...publicPeer(peer), exp: now + PEER_TICKET_TTL_MS }
  const body = toBase64url(JSON.stringify(claims))
  const { privateKey } = await peerTicketKey(secret)
  const signature = await crypto.subtle.sign('Ed25519', privateKey, new TextEncoder().encode(body))
  return `${body}.${bytesToBase64url(new Uint8Array(signature))}`
}
