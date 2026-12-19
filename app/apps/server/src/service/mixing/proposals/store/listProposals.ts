import { desc, eq, ne } from 'drizzle-orm'

import { toProposal } from './toProposal'
import { getDatabase } from '../../../../db'
import { mixingProposals } from '../../../../db/schema'
import type { MixProposal } from '../types'

/** How many decided proposals the list shows after the pending ones. */
export const DECIDED_SHOWN = 20

/** Every pending proposal (oldest first: the order they apply in), then the newest decided ones. */
export function listProposals(): MixProposal[] {
  const db = getDatabase()
  const pending = db
    .select()
    .from(mixingProposals)
    .where(eq(mixingProposals.status, 'pending'))
    .orderBy(mixingProposals.createdAt)
    .all()
  const decided = db
    .select()
    .from(mixingProposals)
    .where(ne(mixingProposals.status, 'pending'))
    .orderBy(desc(mixingProposals.decidedAt))
    .limit(DECIDED_SHOWN)
    .all()
  return [...pending, ...decided].map(toProposal)
}
