import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { getPage, pageSummary } from '../../pages'

export const pageReadTool = defineTool({
  name: 'page_read',
  description:
    "Read a page's source (jsx or html) and data, to change it and show it again with page_show and its id.",
  input: z.object({ id: pageIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id }) => {
    const page = getPage(id)
    return { ...pageSummary(page), source: page.source, data: page.data }
  },
})
