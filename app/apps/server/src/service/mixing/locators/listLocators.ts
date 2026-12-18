import { asc } from 'drizzle-orm'

import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'

export function listLocators(): MixLocator[] {
  return getDatabase()
    .select()
    .from(mixingLocators)
    .orderBy(asc(mixingLocators.at))
    .all()
    .map((row) => ({ id: row.id, name: row.name, at: row.at.getTime() }))
}
