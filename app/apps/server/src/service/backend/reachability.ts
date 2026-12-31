import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'

const logger = createLogger('backend')

/** While a service stays down, its outage is logged again this often. */
const REMIND_EVERY_MS = 10 * 60 * 1000

/**
 * What of Church Hub's backend this computer talks to: the cloud sync
 * service, and the signaling relay phones away from the church meet it on.
 * Work that only logs its outage has its own name (`sync:media`), so it
 * never flips what the indicator shows.
 */
export type BackendService = 'sync' | 'relay' | `sync:${string}`

interface Outage {
  since: number
  remindedAt: number
}

const outages = new Map<BackendService, Outage>()
const listeners = new Set<() => void>()

/** Calls `listener` whenever what pages show of the sync service or the relay changes. */
export function onReachabilityChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Since when `service` hasn't answered; null while it does. */
export function unreachableSince(service: BackendService): number | null {
  return outages.get(service)?.since ?? null
}

/**
 * `service` didn't answer: the first time it says so once at warning level,
 * then at most every ten minutes, so an outage never floods the log.
 */
export function markUnreachable(service: BackendService, error: unknown) {
  const now = Date.now()
  const outage = outages.get(service)
  if (!outage) {
    outages.set(service, { since: now, remindedAt: now })
    logger.warning(
      `${service} is not answering (${toErrorMessage(error)}); everything else keeps working, retrying in the background`,
    )
    notify(service)
    return
  }
  if (now - outage.remindedAt < REMIND_EVERY_MS) return
  outage.remindedAt = now
  logger.warning(
    `${service} still not answering after ${minutesSince(outage.since)} min (${toErrorMessage(error)})`,
  )
}

/** `service` answered: an outage, if there was one, is over. */
export function markReachable(service: BackendService) {
  const outage = outages.get(service)
  if (!outage) return
  outages.delete(service)
  logger.info(
    `${service} answers again after ${minutesSince(outage.since)} min`,
  )
  notify(service)
}

function minutesSince(time: number): number {
  return Math.round((Date.now() - time) / 60_000)
}

/** Only the sync service and our own relay change what pages show. */
function notify(service: BackendService) {
  if (service === 'sync' || service === 'relay') announceBackendStatus()
}

/** What pages show of the backend changed: every listener reads it again. */
export function announceBackendStatus(): void {
  for (const listener of listeners) listener()
}
