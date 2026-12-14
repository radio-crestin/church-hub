import { and, asc, eq } from 'drizzle-orm'

import { withUndone } from './withUndone'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { MixChange } from '../types'

/** A group's applied changes, oldest first. */
export function getAppliedGroup(groupId: string): MixChange[] {
  const rows = getDatabase()
    .select()
    .from(mixingChanges)
    .where(
      and(
        eq(mixingChanges.groupId, groupId),
        eq(mixingChanges.status, 'applied'),
      ),
    )
    .orderBy(asc(mixingChanges.id))
    .all()
  return withUndone(rows)
}
