import { eq } from 'drizzle-orm'

import { toPerformer } from './toPerformer'
import type { Performer } from './types'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingPerformers,
} from '../../../db/schema/mixing-performers'

/** A performer by id, or null. */
export function findPerformer(performerId: string): Performer | null {
  const db = getDatabase()
  const row = db
    .select()
    .from(mixingPerformers)
    .where(eq(mixingPerformers.id, performerId))
    .get()
  if (!row) return null
  const bandIds = db
    .select()
    .from(mixingBandMembers)
    .where(eq(mixingBandMembers.performerId, performerId))
    .all()
    .map((m) => m.bandId)
  return toPerformer(row, bandIds)
}
