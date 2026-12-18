/** Church Hub's MCP server, as an agent's tools name it (server: MCP_SERVER_NAME). */
const MIXING_SERVER = 'church-hub'

/**
 * A tool's name to read: an MCP tool as its server and its words
 * (`mcp__church-hub__set_fader` → `church-hub`, `set fader`), any other
 * as it is (`Bash`). `mixing` marks Church Hub's own tools.
 */
export function toolName(name: string): {
  server: string | null
  tool: string
  mixing: boolean
} {
  const [, server, tool] = name.match(/^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/) ?? []
  if (!server || !tool) return { server: null, tool: name, mixing: false }
  return {
    server,
    tool: tool.replace(/_/g, ' '),
    mixing: server === MIXING_SERVER,
  }
}
