import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { readPlaybookStatus, readSundayStatus } from '../../playbooks'

export const playbookStatusTool = defineTool({
  name: 'playbook_status',
  description:
    "Where a playbook's steps stand today: each step verified (Church Hub sees it done from the app's real state: the console connected, the stage planned, a scene saved today…), done or skipped (marked today by an agent or the user), recheck (marked done but its check now fails) or todo, with the mixer it acts on and the run going in it. Without playbookId: the Sunday playbooks in order (room-setup, prepare-sunday, power-up, soundcheck, run-service, shut-down), the other playbooks running now, and every check. Read it before the first step of a playbook, and start at the first step still to do.",
  input: z.object({
    playbookId: z
      .string()
      .optional()
      .describe('A playbook id; leave out for the whole Sunday'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ playbookId }) =>
    playbookId ? readPlaybookStatus(playbookId) : readSundayStatus(),
})
