/** The agents Church Hub can find and connect itself: command-line programs. */
export const CLI_AGENTS = ['claude-code', 'codex'] as const

export type CliAgentId = (typeof CLI_AGENTS)[number]

/** Every agent Settings › Mixing › AI agents lists. */
export type AgentId = CliAgentId | 'claude-desktop'

export const AGENT_IDS: AgentId[] = [...CLI_AGENTS, 'claude-desktop']

/** Each agent's name, as the change log records it (agentName.ts). */
export const AGENT_NAMES: Record<AgentId, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'claude-desktop': 'Claude Desktop',
}

/** The program each command-line agent runs as. */
export const AGENT_PROGRAMS: Record<CliAgentId, string> = {
  'claude-code': 'claude',
  codex: 'codex',
}

/** The name Church Hub's MCP server is registered under in each agent's config. */
export const AGENT_SERVER_NAME = 'church-hub'

export function isCliAgent(value: unknown): value is CliAgentId {
  return CLI_AGENTS.includes(value as CliAgentId)
}
