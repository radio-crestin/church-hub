import type { JSONRPCMessage } from '@modelcontextprotocol/server'

/** The answer to a request Church Hub couldn't take (not running, or the token refused). */
export function notRunningReply(
  message: JSONRPCMessage,
  url: URL,
  error: unknown,
): JSONRPCMessage | null {
  if (!('id' in message) || !('method' in message)) return null
  return {
    jsonrpc: '2.0',
    id: message.id,
    error: {
      code: -32000,
      message: `Church Hub didn't answer at ${url.origin}: open Church Hub on this computer, and check CHURCH_HUB_URL and CHURCH_HUB_AGENT_TOKEN from Mixing › Settings › Connect an agent. (${error instanceof Error ? error.message : String(error)})`,
    },
  }
}
