import {
  DEFAULT_THINKING_LEVEL,
  isThinkingLevel,
  type ThinkingLevels,
} from './thinkingLevels'
import { getSetting } from '../../../settings'
import type { CliAgentId } from '../cli/agentIds'

/** This PC's setting (app_settings, never synced; the settings API leaves it alone). */
export const AGENT_THINKING_KEY = 'mixing_agent_thinking'

/** The level each new agent starts with; a missing or unknown one is the default. */
export function readThinkingLevels(): ThinkingLevels {
  const value = getSetting('app_settings', AGENT_THINKING_KEY)?.value
  const saved = (value ? JSON.parse(value) : {}) as Record<string, unknown>
  const pick = (agent: CliAgentId) => {
    const level = saved[agent]
    return isThinkingLevel(agent, level) ? level : DEFAULT_THINKING_LEVEL
  }
  return { 'claude-code': pick('claude-code'), codex: pick('codex') }
}
