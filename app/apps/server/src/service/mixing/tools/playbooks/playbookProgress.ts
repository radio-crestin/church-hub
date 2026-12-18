import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { reportProgress } from '../../playbooks'

export const playbookProgressTool = defineTool({
  name: 'playbook_progress',
  description:
    'Report where you are in a playbook, so Church Hub shows it in Mixing. Call it when each step starts and when the playbook ends. Replies with the step ("Step n/N: title.") and whether the user must act in it.',
  input: z.object({
    playbookId: z.string().describe('Playbook id'),
    step: z
      .number()
      .int()
      .min(1)
      .describe('The step being worked on (the last one when done)'),
    status: z
      .enum(['running', 'waiting-for-user', 'done', 'failed', 'stopped'])
      .default('running'),
    note: z
      .string()
      .max(300)
      .optional()
      .describe('One line on what is happening or what the step found'),
  }),
  permission: 'mixing.control',
  run: (input, caller) => reportProgress(input, caller),
})
