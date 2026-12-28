import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { requireRunning } from './requireRunning'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastResetLoudnessTool = defineTool({
  name: 'broadcast_reset_loudness',
  description:
    "Starts the broadcast mix's integrated loudness and loudness range again from now (at the start of a service).",
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.control',
  run: ({ mixer }) => {
    const mixerId = virtualMixerId(mixer)
    requireRunning(mixerId)
    return callBroadcast('resetLoudness')
  },
})
