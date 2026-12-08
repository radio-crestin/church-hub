import { hashToken } from '../hashToken'
import { SyncError } from '../SyncError'
import { fromBase64url, toBase64url } from './base64url'
import { constantTimeEqual } from '../../utils/constantTimeEqual'
import type { OwnerIdentity } from './OwnerIdentity'

/** How long a sign-in lets the owner act (recover, reset, transfer). */
export const OWNER_TICKET_TTL_SECONDS = 60 * 60

/**
 * The tickets the service hands out, signed with SYNC_SECRET under their
 * own names, so none passes for another:
 * - owner (`cho_`): every Google sign-in; the owner's proof (recover,
 *   reset, transfer…)
 * - admin (`cha_`): a Church Hub super admin's, beside the owner's, only to
 *   the web app's sign-in page, for an allowlisted account (adminTicket.ts)
 * - member (`chm_`), memberAdmin (`chma_`): what the web app's kept
 *   sign-in renews (routes/memberSession.ts), a member's or a super
 *   admin's; only the member routes take them (verifyMemberTicket), never as
 *   the owner's proof, which takes a fresh Google sign-in
 */
export type TicketKind = 'owner' | 'admin' | 'member' | 'memberAdmin'
const PREFIX: Record<TicketKind, string> = {
  owner: 'cho',
  admin: 'cha',
  member: 'chm',
  memberAdmin: 'chma',
}
const KIND_OF_PREFIX = new Map(
  Object.entries(PREFIX).map(([kind, prefix]) => [prefix, kind as TicketKind])
)
const TICKET = /^(ch[a-z]{1,2})_([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/

interface TicketPayload {
  sub: string
  email: string
  /** Unix seconds it expires at. */
  exp: number
}

function sign(kind: TicketKind, payload: string, secret: string): Promise<string> {
  return hashToken(`${kind}-ticket:${payload}`, secret)
}

/**
 * A ticket of `kind` for a Google-verified account, valid an hour, or
 * until `notAfter` (unix seconds) when that comes first.
 */
export async function createTicket(
  kind: TicketKind,
  account: OwnerIdentity,
  secret: string,
  now = Math.floor(Date.now() / 1000),
  notAfter = Number.POSITIVE_INFINITY
): Promise<{ ticket: string; expiresAt: number }> {
  const exp = Math.min(now + OWNER_TICKET_TTL_SECONDS, notAfter)
  const payload = toBase64url(
    JSON.stringify({ sub: account.googleSub, email: account.email, exp })
  )
  return {
    ticket: `${PREFIX[kind]}_${payload}.${await sign(kind, payload, secret)}`,
    expiresAt: exp,
  }
}

/** The kind a ticket says it is (by its prefix, not yet verified); null for none. */
export function ticketKind(ticket: string | undefined | null): TicketKind | null {
  const prefix = ticket?.match(TICKET)?.[1]
  return (prefix && KIND_OF_PREFIX.get(prefix)) || null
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
  const match = ticket?.match(TICKET)
  if (!match || match[1] !== PREFIX[kind]) throw refused
  const [, , payload, signature] = match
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

/** The ticket of an `Authorization: Bearer ch…_…` header (cho_, cha_, chm_, chma_). */
export function ticketFromHeader(header: string | undefined): string | null {
  return header?.match(/^Bearer\s+(ch[a-z]{1,2}_\S+)$/i)?.[1] ?? null
}
