import { deleteExpiredProposals } from './deleteExpiredProposals'
import { createLogger } from '../../utils/logger'

const logger = createLogger('proposals')

const HOURLY_MS = 60 * 60 * 1000

function cleanUp(): void {
  const deleted = deleteExpiredProposals()
  if (deleted > 0) logger.info(`Deleted ${deleted} proposals past their day`)
}

/** Drops proposals older than a service day, at start and then hourly. */
export function startProposalCleanup(): void {
  cleanUp()
  setInterval(cleanUp, HOURLY_MS)
}
