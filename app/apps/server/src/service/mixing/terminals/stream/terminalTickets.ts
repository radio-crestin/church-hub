import { randomBytes } from 'node:crypto'

/** A ticket opens one terminal socket, if used within this time. */
const TICKET_MS = 60_000

export interface TerminalTicket {
  terminalId: string
  /** The person may type: they hold `mixing.terminals_run`. */
  canInput: boolean
  issued: number
}

const tickets = new Map<string, TerminalTicket>()

/**
 * A one-time ticket for a terminal's socket on /ws/terminal: the socket
 * carries no user, so the REST call that issues it checks who may watch or
 * type, with the same auth as the rest of the API.
 */
export function issueTerminalTicket(
  terminalId: string,
  canInput: boolean,
): string {
  const now = Date.now()
  for (const [ticket, entry] of tickets) {
    if (now - entry.issued > TICKET_MS) tickets.delete(ticket)
  }
  const ticket = randomBytes(24).toString('base64url')
  tickets.set(ticket, { terminalId, canInput, issued: now })
  return ticket
}

/** The ticket's terminal and rights, once; null when it is unknown, used or late. */
export function redeemTerminalTicket(ticket: unknown): TerminalTicket | null {
  if (typeof ticket !== 'string') return null
  const entry = tickets.get(ticket)
  tickets.delete(ticket)
  if (!entry || Date.now() - entry.issued > TICKET_MS) return null
  return entry
}
