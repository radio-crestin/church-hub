/**
 * How much an agent that Church Hub starts in a terminal may do without
 * asking: one mode per command-line agent, turned into its own flags by
 * agentPermissionArgs.
 */
export const CLAUDE_CODE_MODES = [
  'bypass',
  'accept-edits',
  'ask',
  'plan',
] as const
export const CODEX_MODES = ['full-access', 'ask'] as const

export type ClaudeCodeMode = (typeof CLAUDE_CODE_MODES)[number]
export type CodexMode = (typeof CODEX_MODES)[number]

export interface AgentPermissionModes {
  claudeCode: ClaudeCodeMode
  codex: CodexMode
}

/**
 * The safer mode of each until an administrator chooses: the computer that
 * runs Church Hub is the one on the projector and the sound desk, so an
 * agent asks before running commands (Claude Code still edits files in its
 * folder by itself).
 */
export const DEFAULT_AGENT_PERMISSION_MODES: AgentPermissionModes = {
  claudeCode: 'accept-edits',
  codex: 'ask',
}
