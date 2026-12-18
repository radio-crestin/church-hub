import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { deletePage } from '../../pages'

export const appPageDeleteTool = defineTool({
  name: 'app_page_delete',
  description: 'Delete a page.',
  input: z.object({ id: pageIdInput }),
  permission: 'mixing.control',
  run: ({ id }) => {
    deletePage(id)
    return { deleted: id }
  },
})
