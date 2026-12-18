import { mixingLogger } from '../../logger'
import { agentConfigFile } from '../cli/agentConfigFile'
import { AGENT_SERVER_NAME, type CliAgentId } from '../cli/agentIds'
import { readConfigText } from '../cli/readConfigText'

/** The MCP servers a config lists: Claude Code's `mcpServers` (user scope), Codex's `[mcp_servers]`. */
function serversIn(agent: CliAgentId, text: string): unknown {
  if (agent === 'claude-code') {
    return (JSON.parse(text) as { mcpServers?: unknown }).mcpServers
  }
  return (Bun.TOML.parse(text) as { mcp_servers?: unknown }).mcp_servers
}

/**
 * Whether Church Hub's MCP server is registered in the agent's user-wide
 * config. A missing file is "not yet"; one that doesn't parse is logged and
 * counts as not connected.
 */
export function isAgentConnected(agent: CliAgentId): boolean {
  const text = readConfigText(agentConfigFile(agent))
  if (text === null) return false
  try {
    const servers = serversIn(agent, text)
    return (
      typeof servers === 'object' &&
      servers !== null &&
      AGENT_SERVER_NAME in servers
    )
  } catch (error) {
    mixingLogger.warn("An agent's config could not be read", {
      agent,
      error: String(error),
    })
    return false
  }
}
