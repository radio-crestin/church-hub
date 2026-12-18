import { asc } from 'drizzle-orm'

import { toBand } from './toBand'
import type { Band } from './types'
import { getDatabase } from '../../../db'
import { mixingBands } from '../../../db/schema/mixing-performers'

/** Every band with its songs and members, by name. */
export function listBands(): Band[] {
  return getDatabase()
    .select()
    .from(mixingBands)
    .orderBy(asc(mixingBands.name))
    .all()
    .map(toBand)
}
