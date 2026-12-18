import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { markPlaybookStep, readPlaybookStatus } from '../../playbooks'

export const appMarkPlaybookStepTool = defineTool({
  name: 'app_mark_playbook_step',
  description:
    "For Church Hub's Mixing page: the person marks a playbook step done or skipped for its day, or clears the mark. Returns the playbook's status.",
  input: z.object({
    playbookId: z.string(),
    step: z.number().int().min(1),
    state: z.enum(['done', 'skipped', 'clear']),
  }),
  permission: 'mixing.control',
  run: ({ playbookId, step, state }, caller) => {
    markPlaybookStep(playbookId, step, state, caller)
    return readPlaybookStatus(playbookId)
  },
})
