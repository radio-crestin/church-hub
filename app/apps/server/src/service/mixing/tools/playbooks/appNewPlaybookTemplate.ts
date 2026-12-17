import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { NEW_PLAYBOOK_TEMPLATE } from '../../playbooks'

export const appNewPlaybookTemplateTool = defineTool({
  name: 'app_new_playbook_template',
  description:
    "For Church Hub's Mixing page: the markdown a new playbook starts from in the editor.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({ markdown: NEW_PLAYBOOK_TEMPLATE }),
})
