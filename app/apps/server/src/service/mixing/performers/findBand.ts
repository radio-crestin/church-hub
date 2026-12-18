import { eq } from 'drizzle-orm'

import { toBand } from './toBand'
import type { Band } from './types'
import { getDatabase } from '../../../db'
import { mixingBands } from '../../../db/schema/mixing-performers'

/** A band by id, or null. */
export function findBand(bandId: string): Band | null {
  const row = getDatabase()
    .select()
    .from(mixingBands)
    .where(eq(mixingBands.id, bandId))
    .get()
  return row ? toBand(row) : null
}
