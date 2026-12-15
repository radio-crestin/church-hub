import { PROPOSAL_LIFETIME_MS } from './types'
import { getRawDatabase } from '../../db'

/** Proposals older than a service day; how many there were. */
export function deleteExpiredProposals(now = Date.now()): number {
  return getRawDatabase()
    .query('DELETE FROM proposals WHERE created_at < ?')
    .run(now - PROPOSAL_LIFETIME_MS).changes
}
