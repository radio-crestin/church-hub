import { applyTracked } from '../changes/applyTracked'
import type { MixValue } from '../types'

interface AutomationChange {
  changes: MixValue[]
  reason: string
  groupId: string
}

/**
 * Writes one follow step as one change group. The default mix and its
 * overrides are what the user saved (`userRule`): the protected-strip and
 * step limits don't apply; the operator's locks and the rate limit do.
 */
export const applyAutomation = (change: AutomationChange) =>
  applyTracked({ ...change, source: 'automation', userRule: true })
