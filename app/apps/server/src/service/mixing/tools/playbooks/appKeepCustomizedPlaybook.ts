import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { keepCustomizedPlaybook, toPlaybookSummary } from '../../playbooks'

export const appKeepCustomizedPlaybookTool = defineTool({
  name: 'app_keep_customized_playbook',
  description:
    "For Church Hub's Mixing page: keep the user's customized copy after its built-in changed, so it is no longer flagged (builtinChanged false).",
  input: z.object({ id: z.string().describe('Playbook id') }),
  permission: 'mixing.control',
  run: ({ id }) => toPlaybookSummary(keepCustomizedPlaybook(id)),
})
