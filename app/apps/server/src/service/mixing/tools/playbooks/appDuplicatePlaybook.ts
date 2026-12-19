import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import {
  duplicatePlaybook,
  playbookAuthor,
  toPlaybookSummary,
} from '../../playbooks'

export const appDuplicatePlaybookTool = defineTool({
  name: 'app_duplicate_playbook',
  description:
    'For Church Hub\'s Mixing page: copy a playbook under a new id (default "<id>-copy") and title (default "<title> (copy)").',
  input: z.object({
    id: z.string().describe('The playbook to copy'),
    newId: z.string().optional().describe("The copy's id"),
    title: z.string().optional().describe("The copy's title"),
  }),
  permission: 'mixing.control',
  run: ({ id, newId, title }, caller) =>
    toPlaybookSummary(
      duplicatePlaybook(id, playbookAuthor(caller), newId, title),
    ),
})
