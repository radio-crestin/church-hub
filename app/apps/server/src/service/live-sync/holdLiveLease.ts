import { liveRequest } from './liveRequest'
import type { LiveTarget } from './liveUrl'
import type { LiveSnapshot } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('live-sync')

/** The backend lets a lease lapse 60 s after it was last renewed. */
const LEASE_TTL_MS = 60_000
/** Three tries a lease: one lost renewal never lets it lapse. */
const RENEW_EVERY_MS = 20_000

/**
 * The church PC's hold on the live state (POST /live/churches/:id/lease),
 * renewed every 20 s: while the backend has it, browsers and phones only
 * follow the PC. `onTaken` hears the backend's state each time the PC takes
 * the lease anew (at start, and after losing it), to decide whose state
 * the church shows. `release` lets it go at once (the PC shutting down).
 */
export function holdLiveLease(
  target: LiveTarget,
  onTaken: (snapshot: LiveSnapshot) => void,
  signal: AbortSignal,
) {
  let heldSince: number | null = null
  let lastRenewed = 0

  async function renew() {
    try {
      const answer = await liveRequest<LiveSnapshot>(target, 'POST', '/lease')
      if (answer.status !== 200) {
        logger.debug(
          `Live lease refused: ${answer.status} ${answer.body.code ?? ''}`,
        )
        return
      }
      const lapsed = Date.now() - lastRenewed > LEASE_TTL_MS
      lastRenewed = Date.now()
      if (heldSince === null || lapsed) {
        heldSince = lastRenewed
        logger.info('This PC holds the church’s live state')
        onTaken(answer.body)
      }
    } catch (error) {
      logger.debug(`Live lease not renewed: ${error}`)
    }
  }

  void renew()
  const timer = setInterval(() => void renew(), RENEW_EVERY_MS)
  signal.addEventListener('abort', () => clearInterval(timer))

  return {
    async release(): Promise<void> {
      clearInterval(timer)
      if (heldSince === null) return
      heldSince = null
      await liveRequest(target, 'DELETE', '/lease').catch((error) =>
        logger.debug(`Live lease not released: ${error}`),
      )
    },
  }
}
