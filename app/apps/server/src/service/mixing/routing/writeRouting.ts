import type { RoutingWrite } from './types'
import { applyTracked } from '../changes/applyTracked'
import { mixValueKey } from '../changes/mixValueKey'
import type { TrackedApply } from '../changes/types'
import { sameMixValue } from '../changes/undo/sameMixValue'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { normalizeMixValues } from '../console/normalizeMixValues'

/**
 * Writes routing values by OSC address as one change-log group (applyTracked), and says which the console took:
 * each is verified when it reads back the value written; a skipped one says why.
 */
export async function writeRouting(
  writes: { address: string; value: string | number }[],
  writer: Pick<
    TrackedApply,
    'source' | 'reason' | 'userId' | 'agent' | 'groupId' | 'unpaced'
  >,
): Promise<RoutingWrite[]> {
  if (writes.length === 0) return []
  const changes = writes.map(({ address, value }) => ({
    ...mixParamOfAddress(address),
    value,
  }))
  const result = await applyTracked({ ...writer, changes })
  const keyOf = (c: {
    target: Parameters<typeof mixValueKey>[0]
    param: string
  }) => mixValueKey(c.target, c.param)
  const applied = new Map(result.applied.map((c) => [keyOf(c.change), c]))
  const skipped = new Map(result.skipped.map((c) => [keyOf(c.change), c]))
  return normalizeMixValues(changes).map((change, i) => {
    const { address, value } = writes[i] as (typeof writes)[number]
    const key = keyOf(change)
    const done = applied.get(key)
    if (done?.after != null && sameMixValue(done.after, change.value)) {
      return { address, value, verified: true }
    }
    const error = done
      ? `it reads back ${String(done.after)}`
      : skipped.has(key)
        ? `skipped (${skipped.get(key)?.skipReason})`
        : result.failed && keyOf(result.failed.change) === key
          ? result.failed.error
          : 'not written: an earlier write failed'
    return { address, value, verified: false, error }
  })
}
