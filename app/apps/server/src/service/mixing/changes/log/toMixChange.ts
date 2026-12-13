import type { mixingChanges } from '../../../../db/schema'
import type { MixValue } from '../../types'
import type { ChangeSource, MixChange, SkipReason } from '../types'

type ChangeRow = typeof mixingChanges.$inferSelect

const parse = (value: string | null) =>
  value === null ? null : (JSON.parse(value) as boolean | number)

export function toMixChange(row: ChangeRow, undone: boolean): MixChange {
  return {
    id: row.id,
    groupId: row.groupId,
    source: row.source as ChangeSource,
    reason: row.reason,
    change: JSON.parse(row.value) as MixValue,
    before: parse(row.beforeValue),
    after: parse(row.afterValue),
    status: row.status as MixChange['status'],
    skipReason: row.skipReason as SkipReason | null,
    undoOf: row.undoOf,
    undone,
    userId: row.userId,
    userName: row.userName,
    createdAt: row.createdAt.getTime(),
  }
}
