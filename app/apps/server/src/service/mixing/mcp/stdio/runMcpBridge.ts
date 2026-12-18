import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { JSONRPCMessage } from '@modelcontextprotocol/server'
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'

import { bridgeTarget } from './bridgeTarget'
import { notRunningReply } from './notRunningReply'

/**
 * `--mcp`: an agent that speaks MCP over stdio (Claude Desktop, Codex)
 * reaches the running Church Hub through this bridge, so every move it
 * makes goes through the app's one mixing service and its change log. It
 * forwards each message to /api/mixing/mcp with the agent token, naming the
 * agent from its own `initialize`. Resolves when the agent closes stdin.
 */
export function runMcpBridge(): Promise<void> {
  const { url, token } = bridgeTarget()
  const stdio = new StdioServerTransport()
  let http: StreamableHTTPClientTransport | null = null
  const pendingInitialize = new Set<string | number>()

  const openHttp = (agent: string) => {
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: {
        headers: {
          ...(token && { Authorization: `Bearer ${token}` }),
          'X-Church-Hub-Agent': agent,
        },
      },
    })
    transport.onmessage = (message) => {
      if ('id' in message && pendingInitialize.delete(message.id ?? '')) {
        const version = (message as { result?: { protocolVersion?: string } })
          .result?.protocolVersion
        if (version) transport.setProtocolVersion(version)
      }
      void stdio.send(message)
    }
    transport.onerror = (error) => process.stderr.write(`${error.message}\n`)
    return transport
  }

  const forward = async (message: JSONRPCMessage) => {
    if ('method' in message && message.method === 'initialize') {
      const params = message.params as { clientInfo?: { name?: string } }
      http ??= openHttp(params.clientInfo?.name ?? 'AI agent')
      if ('id' in message) pendingInitialize.add(message.id)
    }
    http ??= openHttp('AI agent')
    try {
      await http.send(message)
    } catch (error) {
      const reply = notRunningReply(message, url, error)
      if (reply) await stdio.send(reply)
    }
  }

  return new Promise((resolve) => {
    stdio.onmessage = (message) => void forward(message)
    stdio.onclose = () => {
      void http?.close()
      resolve()
    }
    void stdio.start()
  })
}
