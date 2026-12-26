import { deleteExpiredProposals } from './deleteExpiredProposals'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'
import { deleteOldProgramProposals } from '../program-proposals/deleteOldProgramProposals'

const logger = createLogger('proposals')

const HOURLY_MS = 60 * 60 * 1000

function cleanUp(): void {
  const deleted = deleteExpiredProposals()
  if (deleted > 0) logger.info(`Deleted ${deleted} proposals past their day`)
  const programs = deleteOldProgramProposals()
  if (programs > 0) logger.info(`Deleted ${programs} old program proposals`)
}

/**
 * Drops proposals older than a service day, and program proposals older
 * than 30 days, at start and then hourly.
 */
export function startProposalCleanup(): void {
  const run = () => void saveInBackground(cleanUp)
  run()
  setInterval(run, HOURLY_MS)
}
