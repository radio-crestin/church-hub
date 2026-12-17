import { spawn } from 'bun'

interface JsonRpcReply {
  id: number
  result?: Record<string, unknown>
  error?: { code: number; message: string }
}

/**
 * Talks MCP over the sidecar's `--mcp` stdio bridge, as Claude Desktop or
 * Codex do: sends `initialize` and then each request, one JSON line each,
 * and returns the replies by id. Closing stdin must end the bridge.
 */
export async function smokeMcpBridge(
  binaryPath: string,
  env: Record<string, string>,
  requests: { method: string; params?: Record<string, unknown> }[],
): Promise<{ replies: JsonRpcReply[]; exitCode: number }> {
  const bridge = spawn({
    cmd: [binaryPath, '--mcp'],
    env: { PATH: process.env.PATH ?? '', ...env },
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 60_000,
  })
  const messages = [
    {
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'smoke-check', version: '1' },
      },
    },
    { method: 'notifications/initialized' },
    ...requests,
  ]
  const expected = messages.filter(
    (m) => !m.method.startsWith('notifications/'),
  ).length
  const replies: JsonRpcReply[] = []
  const reader = bridge.stdout.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const readReply = async (): Promise<JsonRpcReply> => {
    while (!buffer.includes('\n')) {
      const { value, done } = await reader.read()
      if (done) throw new Error('the bridge closed stdout before answering')
      buffer += decoder.decode(value)
    }
    const end = buffer.indexOf('\n')
    const line = buffer.slice(0, end)
    buffer = buffer.slice(end + 1)
    const message = JSON.parse(line) as Partial<JsonRpcReply>
    // A notification from the server (a log line, a list change) answers nothing.
    return 'id' in message ? (message as JsonRpcReply) : readReply()
  }

  let id = 0
  for (const message of messages) {
    const notification = message.method.startsWith('notifications/')
    const line = notification
      ? { jsonrpc: '2.0', ...message }
      : { jsonrpc: '2.0', id: ++id, ...message }
    bridge.stdin.write(`${JSON.stringify(line)}\n`)
    await bridge.stdin.flush()
    if (!notification) replies.push(await readReply())
  }
  if (replies.length !== expected) throw new Error('missing replies')
  await bridge.stdin.end()
  return { replies, exitCode: await bridge.exited }
}
