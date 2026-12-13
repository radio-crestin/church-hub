import { pruneChanges } from './pruneChanges'
import { toMixChange } from './toMixChange'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { mixValueKey } from '../mixValueKey'
import type { MixChange } from '../types'

export type ChangeEntry = Omit<MixChange, 'id' | 'undone' | 'createdAt'> & {
  /** Rewrites this entry (a console knob still moving); a new one when omitted. */
  id?: number
  createdAt?: number
}

const json = (value: boolean | number | null) =>
  value === null ? null : JSON.stringify(value)

/** Logs one change, or rewrites it under its id; returns it as logged. */
export function upsertChange(entry: ChangeEntry): MixChange {
  const row = {
    groupId: entry.groupId,
    source: entry.source,
    reason: entry.reason,
    paramKey: mixValueKey(entry.change.target, entry.change.param),
    value: JSON.stringify(entry.change),
    beforeValue: json(entry.before),
    afterValue: json(entry.after),
    status: entry.status,
    skipReason: entry.skipReason,
    undoOf: entry.undoOf,
    userId: entry.userId,
    userName: entry.userName,
    createdAt: new Date(entry.createdAt ?? Date.now()),
  }
  const saved = getDatabase()
    .insert(mixingChanges)
    .values({ ...row, id: entry.id })
    .onConflictDoUpdate({ target: mixingChanges.id, set: row })
    .returning()
    .get()
  if (entry.id === undefined) pruneChanges(saved.id)
  return toMixChange(saved, false)
}
