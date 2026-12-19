import { asc, eq } from 'drizzle-orm'

import { withUndone } from './withUndone'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { MixChange } from '../types'

/** The settings an effect type change's new effect reset (`resetOf`), oldest first. */
export function getResetsOf(id: number): MixChange[] {
  const rows = getDatabase()
    .select()
    .from(mixingChanges)
    .where(eq(mixingChanges.resetOf, id))
    .orderBy(asc(mixingChanges.id))
    .all()
  return withUndone(rows)
}
