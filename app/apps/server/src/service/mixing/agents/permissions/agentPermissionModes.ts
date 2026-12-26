/**
 * Whether an agent that Church Hub starts runs commands on this computer:
 * after asking for each one, without asking, or never. Church Hub's own
 * tools go on without asking in every mode, but for those that put someone
 * else's code here (OTHERS_CODE_TOOLS), which count as a command.
 */
export const COMMAND_MODES = ['ask', 'free', 'off'] as const

export type CommandMode = (typeof COMMAND_MODES)[number]

export interface AgentPermissionModes {
  claudeCode: CommandMode
  codex: CommandMode
}

/**
 * Asks first until someone chooses: the computer that runs Church Hub is the
 * one on the projector and the sound desk, and what an agent reads (a page, a
 * file, a message) may tell it to run something.
 */
export const DEFAULT_AGENT_PERMISSION_MODES: AgentPermissionModes = {
  claudeCode: 'ask',
  codex: 'ask',
}

interface CodexPolicy {
  approvalPolicy: string
  sandbox: string
}

/**
 * Codex's own approval policy and sandbox for each mode, in a conversation.
 * `untrusted` asks for every command and edit (`on-request` runs those in its
 * folder unasked), and one that was allowed runs on the computer itself.
 */
export const CODEX_POLICY: Record<CommandMode, CodexPolicy> = {
  ask: { approvalPolicy: 'untrusted', sandbox: 'danger-full-access' },
  free: { approvalPolicy: 'never', sandbox: 'danger-full-access' },
  off: { approvalPolicy: 'never', sandbox: 'read-only' },
}

/**
 * The same in Codex's own terminal. Its config refuses `untrusted`, so to ask
 * first it opens the session's folder as one it doesn't trust, where it asks
 * for every command (launchPlan). Only where the person's own Codex config
 * says when to ask, which wins over that, does this `ask` count: a command
 * that only reads goes on, and one that would change anything or use the
 * network can't, unless the person allows it.
 */
export const CODEX_TERMINAL_POLICY: Record<CommandMode, CodexPolicy> = {
  ...CODEX_POLICY,
  ask: { approvalPolicy: 'on-request', sandbox: 'read-only' },
}
