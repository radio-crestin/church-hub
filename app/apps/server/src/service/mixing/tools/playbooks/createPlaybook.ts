import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import {
  createPlaybook,
  playbookAuthor,
  toPlaybookSummary,
} from '../../playbooks'

export const createPlaybookTool = defineTool({
  name: 'create_playbook',
  description:
    'Create a new playbook from markdown (frontmatter: name (the id), title, description, an equipment list, estimated-time; then "## Steps" with "### 1. Title" steps, each with an "**Agent:**" line and, when the user must act, a "**User:**" line). Only when the user asks for one.',
  input: z.object({
    markdown: z.string().describe('The whole playbook'),
  }),
  permission: 'mixing.control',
  run: ({ markdown }, caller) =>
    toPlaybookSummary(createPlaybook(markdown, playbookAuthor(caller))),
})
