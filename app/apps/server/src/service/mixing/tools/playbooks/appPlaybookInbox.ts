import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { readPlaybookRuns } from '../../playbooks'

export const appPlaybookInboxTool = defineTool({
  name: 'app_playbook_inbox',
  description:
    "For Church Hub's Mixing page: each agent's and person's playbook progress of the last 12 hours, newest first. activeSignals (what records or measures now) is always empty until Church Hub has recordings and measurements.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({ runs: readPlaybookRuns(), activeSignals: [] as string[] }),
})
