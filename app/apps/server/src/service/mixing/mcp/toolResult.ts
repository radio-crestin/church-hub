import type { CallToolResult } from '@modelcontextprotocol/server'

import { ToolImage } from './types'

/** A tool's output as MCP content: an image as image content, the rest as JSON text. */
export function toolResult(output: unknown, notices: string[]): CallToolResult {
  const extra = notices.map((text) => ({ type: 'text' as const, text }))
  if (output instanceof ToolImage) {
    return {
      content: [
        {
          type: 'image',
          data: Buffer.from(output.bytes).toString('base64'),
          mimeType: output.mimeType,
        },
        { type: 'text', text: output.text },
        ...extra,
      ],
    }
  }
  const text =
    typeof output === 'string'
      ? output
      : JSON.stringify(output ?? null, null, 2)
  return { content: [{ type: 'text', text }, ...extra] }
}
