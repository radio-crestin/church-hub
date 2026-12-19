import { z } from 'zod'

import { requireRunning } from './requireRunning'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastPlayStopTool = defineTool({
  name: 'broadcast_play_stop',
  description:
    "Stops a recording playing into the broadcast mix; the console's inputs take over again.",
  input: z.object({}),
  permission: 'mixing.control',
  run: () => {
    requireRunning()
    return callBroadcast('playStop')
  },
})
