import { meshRequest } from './meshRequest'
import { ticketClaims } from './ticketClaims'
import { createLogger } from '../../utils/logger'
import type { LiveTarget } from '../live-sync/liveUrl'

const logger = createLogger('live-mesh')

/** A ticket is renewed this long before it expires (it lasts 10 min). */
const RENEW_BEFORE_MS = 60_000
/** A renewal that failed is tried again this soon. */
const RETRY_MS = 15_000

/**
 * Renews this peer's ticket (POST /live/churches/:id/ticket) shortly
 * before each expires, and hands each new one to `onTicket`, for the peers
 * it is connected to. Returns its stopper.
 */
export function keepTicketFresh(
  target: LiveTarget,
  headers: Record<string, string>,
  first: { peerId: string; ticket: string },
  onTicket: (ticket: string) => void,
  now: () => number,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined

  const schedule = (ticket: string) => {
    const due = ticketClaims(ticket).exp - RENEW_BEFORE_MS - now()
    timer = setTimeout(renew, Math.max(due, RETRY_MS))
  }

  async function renew(): Promise<void> {
    const answer = await meshRequest<{ ticket: string }>(
      target,
      headers,
      '/ticket',
      { peerId: first.peerId },
    ).catch((error) => {
      logger.debug(`Mesh ticket not renewed: ${error}`)
      return null
    })
    if (answer?.status !== 200 || !answer.body?.ticket) {
      logger.debug(`Mesh ticket refused: ${answer?.status ?? 'unreachable'}`)
      timer = setTimeout(renew, RETRY_MS)
      return
    }
    onTicket(answer.body.ticket)
    schedule(answer.body.ticket)
  }

  schedule(first.ticket)
  return () => clearTimeout(timer)
}
