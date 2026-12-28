import { getSetting, upsertSetting } from '../../../settings'
import { emitMixingEvent } from '../../mixingEvents'
import type { PlanText } from '../../planText/planText'

/** Set once AI Mixing's setup came over: it never comes again (app_settings, this computer's). */
const KEY = 'mixing_ai_mixing'

export interface BroughtOver {
  /** Unix ms. */
  at: number
  /** The change set that brought it: one undo puts back what was here. */
  groupId: string
  /** What of AI Mixing's didn't come, or works another way here. */
  left: PlanText[]
  /** The virtual mixer it came into, by its id; absent: the ready-made one, when there was no other. */
  mixerId?: string
}

/** When AI Mixing's setup came over, and what of it didn't; null: it hasn't. */
export function readBroughtOver(): BroughtOver | null {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as BroughtOver) : null
}

/** Remembers it, and tells the open pages. */
export function upsertBroughtOver(brought: BroughtOver): void {
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(brought),
  })
  if (!result.success) {
    throw new Error(
      `Remembering AI Mixing's setup came over failed: ${result.error}`,
    )
  }
  emitMixingEvent({ type: 'broadcast' })
}
