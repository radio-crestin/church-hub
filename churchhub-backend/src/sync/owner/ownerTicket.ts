import { hashToken } from '../hashToken'
import { SyncError } from '../SyncError'
import { fromBase64url, toBase64url } from './base64url'
import { constantTimeEqual } from '../../utils/constantTimeEqual'
import type { OwnerIdentity } from './OwnerIdentity'

/** How long a sign-in lets the owner act (recover, reset, transfer). */
export const OWNER_TICKET_TTL_SECONDS = 60 * 60

/**
 * The two tickets a Google sign-in hands out, signed with SYNC_SECRET under
 * their own names, so neither passes for the other: the owner's (`cho_`,
 * every sign-in) and a Church Hub super admin's (`cha_`, only to the web
 * app's sign-in page, for an allowlisted account: adminTicket.ts).
 */
export type TicketKind = 'owner' | 'admin'
const PREFIX: Record<TicketKind, string> = { owner: 'cho_', admin: 'cha_' }

interface TicketPayload {
  sub: string
  email: string
  /** Unix seconds it expires at. */
  exp: number
}

function sign(kind: TicketKind, payload: string, secret: string): Promise<string> {
  return hashToken(`${kind}-ticket:${payload}`, secret)
}

/** A ticket of `kind` for a Google-verified account, valid an hour. */
export async function createTicket(
  kind: TicketKind,
  account: OwnerIdentity,
  secret: string,
  now = Math.floor(Date.now() / 1000)
): Promise<{ ticket: string; expiresAt: number }> {
  const exp = now + OWNER_TICKET_TTL_SECONDS
  const payload = toBase64url(
    JSON.stringify({ sub: account.googleSub, email: account.email, exp })
  )
  return {
    ticket: `${PREFIX[kind]}${payload}.${await sign(kind, payload, secret)}`,
    expiresAt: exp,
  }
}

/** The account behind a ticket of `kind`; 401 when it is forged, expired or another kind. */
export async function verifyTicket(
  kind: TicketKind,
  ticket: string | undefined | null,
  secret: string
): Promise<OwnerIdentity> {
  const refused = new SyncError(
    401,
    'owner_unauthorized',
    'Sign in with Google again'
  )
  const match = ticket?.match(/^ch[oa]_([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/)
  if (!match || !ticket?.startsWith(PREFIX[kind])) throw refused
  const [, payload, signature] = match
  if (!constantTimeEqual(signature, await sign(kind, payload, secret))) throw refused
  const data = JSON.parse(fromBase64url(payload)) as TicketPayload
  if (data.exp < Math.floor(Date.now() / 1000)) throw refused
  return { googleSub: data.sub, email: data.email }
}

/**
 * What the service hands the PC after a Google sign-in: the account's
 * verified id and email, valid for an hour. The service keeps no session:
 * the ticket is the proof.
 */
export const createOwnerTicket = (owner: OwnerIdentity, secret: string, now?: number) =>
  createTicket('owner', owner, secret, now)

export const verifyOwnerTicket = (ticket: string | undefined | null, secret: string) =>
  verifyTicket('owner', ticket, secret)

/** The ticket of an `Authorization: Bearer cho_…` (or `cha_…`) header. */
export function ticketFromHeader(header: string | undefined): string | null {
  return header?.match(/^Bearer\s+(ch[oa]_\S+)$/i)?.[1] ?? null
}
