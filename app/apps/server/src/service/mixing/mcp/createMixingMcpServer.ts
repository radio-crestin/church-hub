import { McpServer } from '@modelcontextprotocol/server'

import { callTool } from './callTool'
import { KNOW_HOW_INSTRUCTIONS, KNOW_HOW_PROMPTS } from './knowHow'
import { registerKnowHowPrompt } from './registerKnowHowPrompt'
import { toolsFor } from './toolsFor'
import type { ToolCaller } from './types'
import type { Permission } from '../../users'

/**
 * Church Hub's mixing MCP server for one caller: the tools it may use (by
 * permission; a proposals-only session's never write to a mixer), the 30 commands of mixing know-how as prompts, and the
 * know-how's instructions. Every tool is the same function the app's REST
 * twin calls, so there is one set of safety rules and one change log.
 */
export async function createMixingMcpServer(
  caller: ToolCaller,
  permissions: readonly Permission[],
): Promise<McpServer> {
  const server = new McpServer(
    { name: 'church-hub-mixing', version: process.env.APP_VERSION ?? 'dev' },
    { instructions: KNOW_HOW_INSTRUCTIONS },
  )
  for (const tool of await toolsFor(caller, permissions)) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: tool.readOnly ?? false },
      },
      (input: unknown, ctx) =>
        callTool(tool, input, { ...caller, signal: ctx.mcpReq.signal }),
    )
  }
  for (const prompt of KNOW_HOW_PROMPTS) registerKnowHowPrompt(server, prompt)
  return server
}
