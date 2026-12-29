import { and, asc, eq } from 'drizzle-orm'

import { type ChangeFilter, changeCondition } from './changeFilter'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { shortMixerValue } from '../../mixers/changes/shortMixerValue'
import type { MixDiffEntry } from '../../scenes/types'
import type { MixParamValue, MixValue } from '../../types'
import { sameMixValue } from '../undo/sameMixValue'

const parse = (value: string | null) =>
  value === null ? null : (JSON.parse(value) as MixParamValue)

/**
 * What the changes within the filter did in the end, per parameter: the
 * value before the first → after the last, and how many changes it took;
 * those that ended where they began are left out. Diff two moments
 * (`since`, `until`), a moment against now (`since`), a group or chosen
 * changes. AI Mixing: osc_diff_changes.
 */
export function netChanges(filter: ChangeFilter): MixDiffEntry[] {
  const rows = getDatabase()
    .select()
    .from(mixingChanges)
    .where(and(changeCondition(filter), eq(mixingChanges.status, 'applied')))
    .orderBy(asc(mixingChanges.id))
    .all()
  const net = new Map<string, MixDiffEntry>()
  for (const row of rows) {
    const after = parse(row.afterValue)
    const { target, param, setting } = JSON.parse(row.value) as MixValue &
      Pick<MixDiffEntry, 'setting'>
    const known = net.get(row.paramKey)
    if (known) {
      known.after = after
      known.count++
      if (setting) known.setting = setting
      continue
    }
    net.set(row.paramKey, {
      target,
      param,
      before: parse(row.beforeValue),
      after,
      count: 1,
      ...(setting && { setting }),
    })
  }
  return [...net.values()]
    .filter(
      (entry) =>
        entry.before === null ||
        entry.after === null ||
        !sameMixValue(entry.before, entry.after),
    )
    .map((entry) => ({
      ...entry,
      before: shortMixerValue(entry, entry.before),
      after: shortMixerValue(entry, entry.after),
    }))
}
