/** How long an agent thinks before it answers (service/mixing/agents/thinking/thinkingLevels.ts). */
export type ThinkingLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type ThinkingAgent = 'claude-code' | 'codex'

/** The levels each agent takes, from the quickest. */
export const THINKING_LEVELS: Record<ThinkingAgent, readonly ThinkingLevel[]> =
  {
    'claude-code': ['low', 'medium', 'high', 'xhigh', 'max'],
    codex: ['low', 'medium', 'high', 'xhigh'],
  }

/** GET /api/mixing/agents/thinking: what a new agent starts with. */
export type AgentThinking = Record<ThinkingAgent, ThinkingLevel> & {
  /** Whoever may run a terminal on that computer: the only ones who may change it. */
  canChange: boolean
}
