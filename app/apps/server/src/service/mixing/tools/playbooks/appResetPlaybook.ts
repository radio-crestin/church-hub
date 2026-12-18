import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { resetPlaybook, toPlaybookSummary } from '../../playbooks'

export const appResetPlaybookTool = defineTool({
  name: 'app_reset_playbook',
  description:
    "For Church Hub's Mixing page: put a customized built-in playbook back to the shipped version (the user's copy is deleted).",
  input: z.object({ id: z.string().describe('Playbook id') }),
  permission: 'mixing.control',
  run: ({ id }) => toPlaybookSummary(resetPlaybook(id)),
})
