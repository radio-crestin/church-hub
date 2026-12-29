import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { requireRunning } from './requireRunning'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastPlayStopTool = defineTool({
  name: 'broadcast_play_stop',
  description:
    "Stops a recording playing into the broadcast mix; the console's inputs take over again.",
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.control',
  run: ({ mixer }) => {
    const mixerId = virtualMixerId(mixer)
    requireRunning(mixerId)
    return callBroadcast('playStop')
  },
})
