/** How much Claude Code may do without asking, when Church Hub starts it. */
export const CLAUDE_CODE_MODES = [
  'bypass',
  'accept-edits',
  'ask',
  'plan',
] as const
/** How much Codex may do without asking, when Church Hub starts it. */
export const CODEX_MODES = ['full-access', 'ask'] as const

export type ClaudeCodeMode = (typeof CLAUDE_CODE_MODES)[number]
export type CodexMode = (typeof CODEX_MODES)[number]

/** GET /api/mixing/agents/permissions. */
export interface AgentPermissionModes {
  claudeCode: ClaudeCodeMode
  codex: CodexMode
  /** An administrator: the only one who may change them. */
  canChange: boolean
}
