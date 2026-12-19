import { PROGRAM_PROPOSAL_LIFETIME_MS } from './types'
import { getRawDatabase } from '../../db'

/**
 * Drops program proposals past 30 days, and those of a program deleted
 * since. Returns how many went.
 */
export function deleteOldProgramProposals(now = Date.now()): number {
  return getRawDatabase()
    .query(
      `DELETE FROM program_proposals
        WHERE created_at < ?
           OR schedule_id NOT IN (SELECT id FROM schedules)`,
    )
    .run(now - PROGRAM_PROPOSAL_LIFETIME_MS).changes
}
