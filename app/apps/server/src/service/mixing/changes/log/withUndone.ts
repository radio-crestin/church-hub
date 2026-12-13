import { inArray } from 'drizzle-orm'

import { toMixChange } from './toMixChange'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import type { MixChange } from '../types'

export type ChangeRow = typeof mixingChanges.$inferSelect

/** The rows as changes, each marked when a later change undid it. */
export function withUndone(rows: ChangeRow[]): MixChange[] {
  const ids = rows.map((row) => row.id)
  const undone = new Set(
    ids.length === 0
      ? []
      : getDatabase()
          .select({ undoOf: mixingChanges.undoOf })
          .from(mixingChanges)
          .where(inArray(mixingChanges.undoOf, ids))
          .all()
          .map((row) => row.undoOf),
  )
  return rows.map((row) => toMixChange(row, undone.has(row.id)))
}
