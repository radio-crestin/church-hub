import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { fillArguments } from './fillArguments'
import type { KnowHowPrompt } from './parseCommand'

/** One command of mixing know-how as an MCP prompt, with its one free-text argument. */
export function registerKnowHowPrompt(
  server: McpServer,
  prompt: KnowHowPrompt,
): void {
  server.registerPrompt(
    prompt.name,
    {
      description: prompt.description,
      argsSchema: z.object({
        arguments: z
          .string()
          .optional()
          .describe(prompt.argumentHint ?? 'What to do'),
      }),
    },
    ({ arguments: args }) => ({
      messages: [
        {
          role: 'user',
          content: { type: 'text', text: fillArguments(prompt.body, args) },
        },
      ],
    }),
  )
}
