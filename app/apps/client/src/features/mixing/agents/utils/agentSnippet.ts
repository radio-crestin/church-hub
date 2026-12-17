import type { AgentClient, AgentConnection } from '../types'

const quote = (text: string) => JSON.stringify(text)

/**
 * The setup an agent needs, in its own format: a `claude mcp add` command
 * (HTTP), Claude Desktop's JSON config (the stdio bridge) or Codex's TOML
 * (the stdio bridge). `token` replaces the real one for display.
 */
export function agentSnippet(
  client: AgentClient,
  connection: AgentConnection,
  token = connection.token,
): string {
  const env = { ...connection.stdio.env, CHURCH_HUB_AGENT_TOKEN: token }
  switch (client) {
    case 'claude-code':
      return [
        `claude mcp add --transport http church-hub ${connection.url}`,
        `--header ${quote(`Authorization: Bearer ${token}`)}`,
        `--header ${quote('X-Church-Hub-Agent: Claude Code')}`,
        // One line: the same command in a Unix shell, PowerShell and cmd.
      ].join(' ')
    case 'claude-desktop':
      return JSON.stringify(
        {
          mcpServers: {
            'church-hub': {
              command: connection.stdio.command,
              args: connection.stdio.args,
              env,
            },
          },
        },
        null,
        2,
      )
    case 'codex':
      return [
        '[mcp_servers.church-hub]',
        `command = ${quote(connection.stdio.command)}`,
        `args = [${connection.stdio.args.map(quote).join(', ')}]`,
        `env = { ${Object.entries(env)
          .map(([key, value]) => `${key} = ${quote(value)}`)
          .join(', ')} }`,
      ].join('\n')
  }
}
