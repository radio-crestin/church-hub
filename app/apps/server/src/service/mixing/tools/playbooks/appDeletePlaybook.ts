import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { deletePlaybook } from '../../playbooks'

export const appDeletePlaybookTool = defineTool({
  name: 'app_delete_playbook',
  description:
    "For Church Hub's Mixing page: delete a user's playbook. A built-in can't be deleted, only reset (app_reset_playbook).",
  input: z.object({ id: z.string().describe('Playbook id') }),
  permission: 'mixing.control',
  run: ({ id }) => {
    deletePlaybook(id)
    return { deleted: id }
  },
})
