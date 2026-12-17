import type { mixingChanges } from '../../../../db/schema'
import type { MixParamValue, MixValue } from '../../types'
import type { ChangeSource, MixChange, SkipReason } from '../types'

type ChangeRow = typeof mixingChanges.$inferSelect

const parse = (value: string | null) =>
  value === null ? null : (JSON.parse(value) as MixParamValue)

export function toMixChange(
  row: ChangeRow,
  undoneBy: number | null,
): MixChange {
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
    undoneBy,
    user: row.userId === null ? null : { id: row.userId, name: row.userName },
    agent: row.agentName,
    at: row.createdAt.getTime(),
  }
}
