import { eq } from 'drizzle-orm'

import { listBandSongs } from './listBandSongs'
import type { Band } from './types'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  type mixingBands,
} from '../../../db/schema/mixing-performers'

export function toBand(row: typeof mixingBands.$inferSelect): Band {
  return {
    id: row.id,
    name: row.name,
    target: JSON.parse(row.target),
    songs: listBandSongs(row.id),
    memberIds: getDatabase()
      .select()
      .from(mixingBandMembers)
      .where(eq(mixingBandMembers.bandId, row.id))
      .all()
      .map((m) => m.performerId),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}
