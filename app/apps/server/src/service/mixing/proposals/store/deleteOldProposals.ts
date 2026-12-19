import { desc, inArray, ne } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingProposals } from '../../../../db/schema'

/** The decided proposals kept; older ones go (their changes stay in Changes). */
const DECIDED_KEPT = 200

/** Drops the decided proposals older than the newest DECIDED_KEPT. */
export function deleteOldProposals(): void {
  const db = getDatabase()
  const old = db
    .select({ id: mixingProposals.id })
    .from(mixingProposals)
    .where(ne(mixingProposals.status, 'pending'))
    .orderBy(desc(mixingProposals.decidedAt))
    .limit(-1)
    .offset(DECIDED_KEPT)
    .all()
    .map((row) => row.id)
  if (old.length === 0) return
  db.delete(mixingProposals).where(inArray(mixingProposals.id, old)).run()
}
