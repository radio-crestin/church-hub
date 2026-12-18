import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { cancelSyncTest } from '../../obs/run/cancelSyncTest'
import { summarizeRun } from '../../obs/run/summarizeRun'

export const obsSyncCancelTool = defineTool({
  name: 'obs_sync_cancel',
  description:
    'Cancel the running camera sync test; OBS is put back as it was (program scene, mutes, the test scene removed).',
  input: z.object({}),
  permission: 'mixing.control',
  run: async () => summarizeRun(await cancelSyncTest(), true),
})
