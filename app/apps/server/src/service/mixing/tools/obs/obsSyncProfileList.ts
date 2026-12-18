import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listSyncProfiles } from '../../obs/profiles/listSyncProfiles'

export const obsSyncProfileListTool = defineTool({
  name: 'obs_sync_profile_list',
  description:
    "Saved camera sync profiles (one per setup, optionally for one OBS scene): the mixer audio's sync offset and each camera's Render Delay.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listSyncProfiles(),
})
