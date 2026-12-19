import { MCP_FLAG } from './mcpFlag'
import { runMcpBridge } from './runMcpBridge'

// Runs only as the stdio MCP bridge (`--mcp`). Imported first by the server
// entry, so its top-level await holds the rest of the server back: no port,
// no database, no second console connection. A dedicated flag, because Bun's
// compiled binary ignores Node flags like `-e` (CLAUDE.md, Cross-platform).
if (process.argv.includes(MCP_FLAG)) {
  await runMcpBridge()
  process.exit(0)
}
