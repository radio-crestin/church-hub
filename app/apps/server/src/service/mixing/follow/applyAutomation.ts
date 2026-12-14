import { applyMix } from '../console/applyMix'
import type { MixValue } from '../types'

interface AutomationChange {
  changes: MixValue[]
  reason: string
  groupId: string
}

/**
 * Writes the following's changes as one group. Until Changes (applyTracked)
 * is on release/mixing this calls applyMix; then it becomes
 * `applyTracked({ ...change, source: 'automation' })`, which skips the
 * operator's locked parameters.
 */
export const applyAutomation = ({ changes }: AutomationChange) =>
  applyMix(changes)
