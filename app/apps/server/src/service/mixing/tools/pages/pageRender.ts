import { z } from 'zod'

import { pageSourceFields } from './pageInputs'
import { toPageSource } from './toPageSource'
import { defineTool } from '../../mcp/defineTool'
import { renderPage } from '../../pages'

export const pageRenderTool = defineTool({
  name: 'page_render',
  description:
    'Render a page (jsx or html, as page_show takes them) to its self-contained HTML without showing or saving it: to check it compiles, or to see exactly what the app would show.',
  input: z.object(pageSourceFields),
  permission: 'mixing.view',
  readOnly: true,
  run: (input) => ({ html: renderPage(toPageSource(input)) }),
})
