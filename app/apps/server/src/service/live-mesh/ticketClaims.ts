import { base64urlToBytes } from './base64urlToBytes'
import type { PeerClaims } from './types'

/** What a ticket says, unchecked (its own, to know when it expires). */
export function ticketClaims(ticket: string): PeerClaims {
  const body = ticket.split('.')[0] ?? ''
  return JSON.parse(new TextDecoder().decode(base64urlToBytes(body)))
}
