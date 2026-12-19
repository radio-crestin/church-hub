import { z } from 'zod'

import { listBroadcastVersions } from '../../broadcast/changes/listBroadcastVersions'
import { defineTool } from '../../mcp/defineTool'

export const broadcastVersionsTool = defineTool({
  name: 'broadcast_versions',
  description:
    "The broadcast mix's change sets, newest first (at most 50): what each was for, when, who made it and how many " +
    'changes it holds. broadcast_restore takes the mix back to before one of them.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listBroadcastVersions(),
})
