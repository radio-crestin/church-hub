import {
  type AgentPermissionModes,
  CODEX_TERMINAL_POLICY,
} from './agentPermissionModes'

/** Claude Code's tools that run a command. */
const CLAUDE_COMMAND_TOOLS = 'Bash,PowerShell,Monitor'

/**
 * The command-line flags that start an agent in its mode (Settings › Mixing ›
 * AI agents); none for an agent without one. Pure: whoever starts the agent
 * reads the modes (readAgentPermissionModes) and puts these after the
 * program's name.
 */
export function agentPermissionArgs(
  agentId: string,
  modes: AgentPermissionModes,
): string[] {
  if (agentId === 'claude-code') {
    switch (modes.claudeCode) {
      case 'free':
        return ['--dangerously-skip-permissions']
      case 'ask':
        return ['--permission-mode', 'default']
      case 'off':
        return [
          '--permission-mode',
          'default',
          '--disallowedTools',
          CLAUDE_COMMAND_TOOLS,
        ]
    }
  }
  if (agentId === 'codex') {
    const { approvalPolicy, sandbox } = CODEX_TERMINAL_POLICY[modes.codex]
    return [
      `approval_policy='${approvalPolicy}'`,
      `sandbox_mode='${sandbox}'`,
      ...(modes.codex === 'off' ? ['features.shell_tool=false'] : []),
    ].flatMap((value) => ['-c', value])
  }
  return []
}
