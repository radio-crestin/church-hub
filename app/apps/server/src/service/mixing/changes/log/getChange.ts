import { eq } from 'drizzle-orm'

import { withUndone } from './withUndone'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { MixChange } from '../types'

export function getChange(id: number): MixChange | null {
  const row = getDatabase()
    .select()
    .from(mixingChanges)
    .where(eq(mixingChanges.id, id))
    .get()
  return row ? (withUndone([row])[0] ?? null) : null
}
