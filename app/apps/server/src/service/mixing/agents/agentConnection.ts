import { readAgentToken } from './readAgentToken'
import { getServerPort } from '../../../utils/serverPort'
import { isCompiledSidecar } from '../analysis/isCompiledSidecar'
import { MCP_FLAG } from '../mcp/stdio/mcpFlag'

/** How an agent on this computer connects: over HTTP, or the sidecar's stdio bridge. */
export interface AgentConnection {
  url: string
  token: string
  stdio: {
    command: string
    args: string[]
    env: Record<string, string>
    /** The command's path changes at every start (a Linux AppImage's mount): paste it again after a restart. */
    temporary: boolean
  }
}

/**
 * What Settings › Connect an agent shows: the MCP endpoint, the agent token,
 * and the command that starts the stdio bridge (the sidecar itself with
 * `--mcp`; in development, Bun with the server's entry in front of it).
 */
export function agentConnection(): AgentConnection {
  const url = `http://127.0.0.1:${getServerPort()}/api/mixing/mcp`
  const token = readAgentToken()
  return {
    url,
    token,
    stdio: {
      command: process.execPath,
      args: isCompiledSidecar() ? [MCP_FLAG] : [Bun.main, MCP_FLAG],
      env: { CHURCH_HUB_URL: url, CHURCH_HUB_AGENT_TOKEN: token },
      temporary: Boolean(process.env.APPIMAGE),
    },
  }
}
