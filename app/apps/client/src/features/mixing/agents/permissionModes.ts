/** Whether an agent Church Hub starts runs commands on its computer: after asking, without asking, or never. */
export const COMMAND_MODES = ['ask', 'free', 'off'] as const

export type CommandMode = (typeof COMMAND_MODES)[number]

/** GET /api/mixing/agents/permissions. */
export interface AgentPermissionModes {
  claudeCode: CommandMode
  codex: CommandMode
  /** The person's own Codex settings say when it asks: asking first, its own terminal then runs no commands. */
  codexSetsApproval: boolean
  /** Whoever may run a terminal on that computer: the only ones who may change them. */
  canChange: boolean
}
