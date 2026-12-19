import { aiSetTooSoon, tooManyWrites } from './automationWrites'
import { checkChange } from './checkChange'
import { getPreacherChannel } from './preacherChannel'
import { readMixValues } from '../../console/readMixValues'
import type { MixParamValue, MixValue } from '../../types'
import { lockedKeys } from '../locks/lockedKeys'
import { mixValueKey } from '../mixValueKey'
import type { SkipReason, TrackedApply } from '../types'

export interface GuardedChange {
  change: MixValue
  /** What the console had when checked. */
  current: MixParamValue
  skip: SkipReason | null
}

/**
 * Checks automation's or the assistant's changes against the operator's
 * locks and the safety limits (checkChange); a proposal a person applied
 * isn't held to the agent's pace. Throws as applyMix does for a
 * change the console doesn't have, or when it isn't connected.
 */
export async function guardChanges(
  input: TrackedApply,
): Promise<GuardedChange[]> {
  const current = await readMixValues(input.changes)
  const keys = input.changes.map((c) => mixValueKey(c.target, c.param))
  const locked = lockedKeys(keys)
  const preacherChannel = getPreacherChannel()
  const paced = input.approved !== true
  const aiTooSoon = paced && input.source === 'ai' && aiSetTooSoon()
  return input.changes.map((change, i) => {
    const key = keys[i] as string
    const now = current[i] as MixParamValue
    const skip = checkChange({
      change,
      source: input.source,
      current: now,
      locked: locked.has(key),
      tooManyWrites: aiTooSoon || (paced && tooManyWrites(key)),
      preacherChannel,
      userRule: input.userRule === true,
    })
    return { change, current: now, skip }
  })
}
