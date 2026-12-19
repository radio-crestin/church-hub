import { and, desc, ne, notInArray } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingProposals } from '../../../../db/schema'

/** The decided proposals kept; older ones go (their changes stay in Changes). */
const DECIDED_KEPT = 200

/** Drops the decided proposals older than the newest DECIDED_KEPT. */
export function deleteOldProposals(): void {
  const db = getDatabase()
  const kept = db
    .select({ id: mixingProposals.id })
    .from(mixingProposals)
    .where(ne(mixingProposals.status, 'pending'))
    .orderBy(desc(mixingProposals.decidedAt))
    .limit(DECIDED_KEPT)
  db.delete(mixingProposals)
    .where(
      and(
        ne(mixingProposals.status, 'pending'),
        notInArray(mixingProposals.id, kept),
      ),
    )
    .run()
}
