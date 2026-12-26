import type { RequestContext } from '../../../middleware/types'

/**
 * The owner signed in on this PC (T-172): the service's one-hour ticket and
 * the account it names. In memory only: it is never saved or backed up, so
 * a backup file can't act as the owner.
 */
export interface OwnerSession {
  ticket: string
  /** The sync service that signed it, the only one it is sent to. */
  serviceUrl: string
  email: string
  /** Unix seconds. */
  expiresAt: number
  /**
   * The local user who started this Google sign-in on this PC (null: the
   * PC's own window): the one person here the owner's account is.
   */
  signedInBy: number | null
}

let session: OwnerSession | null = null

/** The signed-in owner, or null once the ticket has expired. */
export function getOwnerSession(): OwnerSession | null {
  if (session && session.expiresAt <= Math.floor(Date.now() / 1000)) {
    session = null
  }
  return session
}

export function setOwnerSession(next: OwnerSession | null): void {
  session = next
}

/**
 * Who a request comes from, as an owner session records it: a local user,
 * or the PC's own window (null); undefined for anything else.
 */
function callerOf(context: RequestContext | null): number | null | undefined {
  if (!context || context.screenLink) return undefined
  return context.userId ?? (context.authType === 'app' ? null : undefined)
}

/**
 * Whether the caller is who signed in on this PC with Google for the owner
 * session (the PC's own window, or the local user who started that
 * sign-in), while it lasts: the only one here who may act with it.
 */
export function isOwnerSessionCaller(context: RequestContext | null): boolean {
  const current = getOwnerSession()
  const caller = callerOf(context)
  return (
    current !== null && caller !== undefined && current.signedInBy === caller
  )
}

/**
 * The owner session, for the caller who signed in for it. Read where its
 * ticket is used, so a session that changed while a request ran is checked
 * as it is then. Throws owner_only otherwise: no session, or another's.
 */
export function requireOwnerSession(
  context: RequestContext | null,
): OwnerSession {
  const current = getOwnerSession()
  if (!current || !isOwnerSessionCaller(context)) throw new Error('owner_only')
  return current
}

/** The account a ticket names (its payload; the service checks the signature). */
export function readTicketEmail(ticket: string): string | null {
  const payload = ticket.match(/^cho_([A-Za-z0-9_-]+)\./)?.[1]
  if (!payload) return null
  try {
    // 'base64' reads the URL-safe alphabet too, in Bun and in the browser
    // build's `buffer` package, which has no 'base64url'.
    const data = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'))
    return typeof data.email === 'string' ? data.email : null
  } catch {
    return null
  }
}
