import { randomBytes } from 'node:crypto'

/** A ticket is good for one socket, if used within this time. */
const TICKET_MS = 60_000

const tickets = new Map<string, number>()

/**
 * A one-time ticket a page shows on /ws to receive meters: the socket itself
 * carries no user, so the REST call that issues it checks `mixing.view`.
 */
export function issueMeterTicket(): string {
  const now = Date.now()
  for (const [ticket, issued] of tickets) {
    if (now - issued > TICKET_MS) tickets.delete(ticket)
  }
  const ticket = randomBytes(16).toString('hex')
  tickets.set(ticket, now)
  return ticket
}

/** Whether a ticket is good; it can't be used again. */
export function redeemMeterTicket(ticket: unknown): boolean {
  if (typeof ticket !== 'string') return false
  const issued = tickets.get(ticket)
  tickets.delete(ticket)
  return issued !== undefined && Date.now() - issued <= TICKET_MS
}
