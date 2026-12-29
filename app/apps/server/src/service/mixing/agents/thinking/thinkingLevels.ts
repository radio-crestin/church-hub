import type { CliAgentId } from '../cli/agentIds'

/** How long an agent thinks before it answers, from quickest to longest, by the names Claude Code and Codex both use. */
export type ThinkingLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type ThinkingLevels = Record<CliAgentId, ThinkingLevel>

/**
 * The levels each agent takes. Claude Code lowers one its model hasn't to
 * the nearest it has; Codex passes it on, so it gets only those all its
 * models have (gpt-5.5 has no `max`).
 */
export const THINKING_LEVELS: Record<CliAgentId, readonly ThinkingLevel[]> = {
  'claude-code': ['low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['low', 'medium', 'high', 'xhigh'],
}

/** What a new agent starts with until someone chooses. */
export const DEFAULT_THINKING_LEVEL: ThinkingLevel = 'high'

export const isThinkingLevel = (
  agent: CliAgentId,
  level: unknown,
): level is ThinkingLevel =>
  THINKING_LEVELS[agent].includes(level as ThinkingLevel)
