import { asc } from 'drizzle-orm'

import { toPerformer } from './toPerformer'
import type { Performer } from './types'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingPerformers,
} from '../../../db/schema/mixing-performers'

/** Every performer, by name. */
export function listPerformers(): Performer[] {
  const db = getDatabase()
  const members = db.select().from(mixingBandMembers).all()
  return db
    .select()
    .from(mixingPerformers)
    .orderBy(asc(mixingPerformers.name))
    .all()
    .map((row) =>
      toPerformer(
        row,
        members.filter((m) => m.performerId === row.id).map((m) => m.bandId),
      ),
    )
}
