import type { AgentPermissionMode, TerminalAgent } from '../types'

/**
 * How much the agent may do without asking, as its own flags (AI Mixing's
 * agent-permissions): ask for everything, accept edits in its folder, or
 * full access. Church Hub's mixing tools never ask: the server's safety
 * rules and the change log guard them.
 */
export function permissionArgs(
  agent: TerminalAgent,
  mode: AgentPermissionMode,
): string[] {
  if (agent === 'claude-code') {
    if (mode === 'full') return ['--dangerously-skip-permissions']
    return ['--permission-mode', mode === 'edits' ? 'acceptEdits' : 'default']
  }
  if (agent === 'codex') {
    if (mode === 'full') {
      return ['--ask-for-approval', 'never', '--sandbox', 'danger-full-access']
    }
    return [
      '--ask-for-approval',
      mode === 'edits' ? 'on-request' : 'untrusted',
      '--sandbox',
      'workspace-write',
    ]
  }
  return []
}
