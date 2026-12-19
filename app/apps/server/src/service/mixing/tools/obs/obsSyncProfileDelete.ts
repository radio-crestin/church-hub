import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { deleteSyncProfile } from '../../obs/profiles/deleteSyncProfile'

export const obsSyncProfileDeleteTool = defineTool({
  name: 'obs_sync_profile_delete',
  description: 'Delete a saved sync profile (OBS is not changed).',
  input: z.object({ name: z.string().trim().min(1) }),
  permission: 'mixing.control',
  run: ({ name }) => ({ deleted: deleteSyncProfile(name) }),
})
