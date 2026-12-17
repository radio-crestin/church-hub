import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { pageSummary, readPages } from '../../pages'

export const pageListTool = defineTool({
  name: 'page_list',
  description:
    'List the pages agents showed (newest first): their ids, to update one with page_show, and errors: what failed in a page as the app showed it (check after page_show; fix it and show it again with its id).',
  input: z.object({
    agent: z
      .string()
      .optional()
      .describe('Only the pages this agent made, by its name (default: all)'),
    terminalId: z
      .string()
      .optional()
      .describe("Ignored: AI Mixing's terminal tabs; use agent"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .optional()
      .describe('At most this many (default 100)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ agent, limit }) => readPages({ agent, limit }).map(pageSummary),
})
