import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { getPage, pageSummary, renderPage } from '../../pages'

export const appPageHtmlTool = defineTool({
  name: 'app_page_html',
  description:
    'The rendered page, for the app to show in a sandboxed frame (sandbox="allow-scripts", the HTML as srcdoc).',
  input: z.object({ id: pageIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id }) => {
    const page = getPage(id)
    return { ...pageSummary(page), html: renderPage(page) }
  },
})
