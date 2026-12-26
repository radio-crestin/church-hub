import { asc } from 'drizzle-orm'

import { toLocator } from './toLocator'
import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'

export function listLocators(): MixLocator[] {
  return getDatabase()
    .select()
    .from(mixingLocators)
    .orderBy(asc(mixingLocators.at))
    .all()
    .map(toLocator)
}
