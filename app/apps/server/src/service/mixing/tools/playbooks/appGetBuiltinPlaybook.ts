import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { builtinPlaybook } from '../../playbooks'

export const appGetBuiltinPlaybookTool = defineTool({
  name: 'app_get_builtin_playbook',
  description:
    "For Church Hub's Mixing page: the shipped version of a built-in playbook, even when the user customized it (markdown null for any other id).",
  input: z.object({ id: z.string().describe('Playbook id') }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id }) => ({ id, markdown: builtinPlaybook(id) }),
})
