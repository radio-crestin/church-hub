import type { AgentConnection } from '../agentConnection'
import {
  AGENT_NAMES,
  AGENT_SERVER_NAME,
  type CliAgentId,
} from '../cli/agentIds'

/**
 * The agent's own commands that register Church Hub's MCP server for this
 * computer's user: first removing an earlier registration (so a new token
 * or path replaces it), then adding it. Claude Code connects over HTTP with
 * the agent token in a header, in its user scope (every folder); Codex
 * starts the stdio bridge with the token in its environment.
 */
export function connectAgentArgs(
  agent: CliAgentId,
  connection: AgentConnection,
): { remove: string[]; add: string[] } {
  if (agent === 'claude-code') {
    return {
      remove: ['mcp', 'remove', '--scope', 'user', AGENT_SERVER_NAME],
      add: [
        'mcp',
        'add',
        '--transport',
        'http',
        '--scope',
        'user',
        AGENT_SERVER_NAME,
        connection.url,
        // Variadic: the headers come last, after the name and the URL.
        '--header',
        `Authorization: Bearer ${connection.token}`,
        '--header',
        `X-Church-Hub-Agent: ${AGENT_NAMES[agent]}`,
      ],
    }
  }
  return {
    remove: ['mcp', 'remove', AGENT_SERVER_NAME],
    add: [
      'mcp',
      'add',
      AGENT_SERVER_NAME,
      '--env',
      `CHURCH_HUB_URL=${connection.url}`,
      '--env',
      `CHURCH_HUB_AGENT_TOKEN=${connection.token}`,
      '--',
      connection.stdio.command,
      ...connection.stdio.args,
    ],
  }
}
