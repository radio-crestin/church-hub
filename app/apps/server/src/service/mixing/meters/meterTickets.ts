import { randomBytes } from 'node:crypto'

/** A ticket is good for one socket, if used within this time. */
const TICKET_MS = 60_000

/** What its holder may watch: every meter, and with `hearsInputs` this computer's sound inputs too (its microphones). */
export interface MeterRight {
  hearsInputs: boolean
}

const tickets = new Map<string, MeterRight & { issued: number }>()

/**
 * A one-time ticket a page shows on /ws to receive meters: the socket itself
 * carries no user, so the REST call that issues it checks `mixing.view`, and
 * `mixing.control` to hear this computer's inputs.
 */
export function issueMeterTicket(right: MeterRight): string {
  const now = Date.now()
  for (const [ticket, { issued }] of tickets) {
    if (now - issued > TICKET_MS) tickets.delete(ticket)
  }
  const ticket = randomBytes(16).toString('hex')
  tickets.set(ticket, { ...right, issued: now })
  return ticket
}

/** What a ticket lets its holder watch, null when it isn't good; it can't be used again. */
export function redeemMeterTicket(ticket: unknown): MeterRight | null {
  if (typeof ticket !== 'string') return null
  const found = tickets.get(ticket)
  tickets.delete(ticket)
  return found && Date.now() - found.issued <= TICKET_MS
    ? { hearsInputs: found.hearsInputs }
    : null
}
