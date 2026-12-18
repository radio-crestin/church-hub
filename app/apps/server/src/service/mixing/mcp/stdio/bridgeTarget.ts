/** Where the stdio bridge sends an agent's messages: the running app's MCP endpoint and its agent token. */
export function bridgeTarget(): { url: URL; token: string | null } {
  const url =
    process.env.CHURCH_HUB_URL ?? 'http://127.0.0.1:3000/api/mixing/mcp'
  return {
    url: new URL(url),
    token: process.env.CHURCH_HUB_AGENT_TOKEN ?? null,
  }
}
