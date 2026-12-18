import type { AgentPermissionModes } from './agentPermissionModes'

/**
 * The command-line flags that start an agent in its permission mode
 * (Settings › Mixing › AI agents); none for an agent without a mode. Pure:
 * whoever starts the agent reads the modes (readAgentPermissionModes) and
 * puts these after the program's name.
 */
export function agentPermissionArgs(
  agentId: string,
  modes: AgentPermissionModes,
): string[] {
  if (agentId === 'claude-code') {
    switch (modes.claudeCode) {
      case 'bypass':
        return ['--dangerously-skip-permissions']
      case 'accept-edits':
        return ['--permission-mode', 'acceptEdits']
      case 'ask':
        return ['--permission-mode', 'default']
      case 'plan':
        return ['--permission-mode', 'plan']
    }
  }
  if (agentId === 'codex') {
    switch (modes.codex) {
      case 'full-access':
        return [
          '--ask-for-approval',
          'never',
          '--sandbox',
          'danger-full-access',
        ]
      case 'ask':
        return [
          '--ask-for-approval',
          'on-request',
          '--sandbox',
          'workspace-write',
        ]
    }
  }
  return []
}
