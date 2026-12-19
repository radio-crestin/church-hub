import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { reportProgress } from '../../playbooks'

export const playbookProgressTool = defineTool({
  name: 'playbook_progress',
  description:
    'Report where you are in a playbook, so Church Hub ticks it in its checklist and says it in the user\'s chat: "running" when a step starts, "step-done" (note: what it found, one line) or "skipped" when it ends, "done", "failed" or "stopped" when the playbook ends. Starting a later step marks the one before done. Replies with the step ("Step n/N: title."), the mixer it acts on, whether Church Hub already sees it done, and whether the user must act in it.',
  input: z.object({
    playbookId: z.string().describe('Playbook id'),
    step: z
      .number()
      .int()
      .min(1)
      .describe(
        'The step started, done or skipped (the last one when the playbook is done)',
      ),
    status: z
      .enum([
        'running',
        'waiting-for-user',
        'step-done',
        'skipped',
        'done',
        'failed',
        'stopped',
      ])
      .default('running'),
    note: z
      .string()
      .max(300)
      .optional()
      .describe('One line on what is happening or what the step found'),
  }),
  permission: 'mixing.control',
  review: true,
  run: (input, caller) => reportProgress(input, caller),
})
