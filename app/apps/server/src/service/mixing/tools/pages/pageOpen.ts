import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { markPageShown, pageSummary } from '../../pages'

export const pageOpenTool = defineTool({
  name: 'page_open',
  description:
    "Show a saved page in Church Hub's Mixing again, as it is (page_show changes it).",
  input: z.object({ id: pageIdInput }),
  permission: 'mixing.control',
  run: ({ id }) => pageSummary(markPageShown(id)),
})
