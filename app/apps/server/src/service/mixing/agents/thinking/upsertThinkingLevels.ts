import { AGENT_THINKING_KEY, readThinkingLevels } from './readThinkingLevels'
import type { ThinkingLevels } from './thinkingLevels'
import { upsertSetting } from '../../../settings'

/** Saves the levels changed (whoever may run a terminal here: the route checks). */
export function upsertThinkingLevels(
  change: Partial<ThinkingLevels>,
): ThinkingLevels {
  const next = { ...readThinkingLevels(), ...change }
  const result = upsertSetting('app_settings', {
    key: AGENT_THINKING_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving how much agents think failed: ${result.error}`)
  }
  return next
}
