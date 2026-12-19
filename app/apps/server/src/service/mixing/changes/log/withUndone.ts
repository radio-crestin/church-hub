import { inArray } from 'drizzle-orm'

import { toMixChange } from './toMixChange'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { mixerNamer } from '../../mixers/consoleTag'
import type { MixChange } from '../types'

export type ChangeRow = typeof mixingChanges.$inferSelect

/** The rows as changes, each with the undo that undid it since (the latest). */
export function withUndone(rows: ChangeRow[]): MixChange[] {
  const ids = rows.map((row) => row.id)
  const undoneBy = new Map<number, number>()
  if (ids.length > 0) {
    const undos = getDatabase()
      .select({ id: mixingChanges.id, undoOf: mixingChanges.undoOf })
      .from(mixingChanges)
      .where(inArray(mixingChanges.undoOf, ids))
      .all()
    for (const undo of undos) {
      const undone = undo.undoOf as number
      undoneBy.set(undone, Math.max(undoneBy.get(undone) ?? 0, undo.id))
    }
  }
  const mixerOf = mixerNamer()
  return rows.map((row) =>
    toMixChange(row, undoneBy.get(row.id) ?? null, mixerOf),
  )
}
