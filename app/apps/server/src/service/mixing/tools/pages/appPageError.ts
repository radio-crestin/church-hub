import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { recordPageError } from '../../pages'

export const appPageErrorTool = defineTool({
  name: 'app_page_error',
  description:
    'Record what failed in a page as the app showed it, for the agent that made it (page_list, page_read). The last 5 are kept; a new version clears them.',
  input: z.object({
    id: pageIdInput,
    message: z.string().min(1).max(4000),
  }),
  // Whoever sees the page reports what failed in it.
  permission: 'mixing.view',
  run: ({ id, message }) => ({ errors: recordPageError(id, message).errors }),
})
