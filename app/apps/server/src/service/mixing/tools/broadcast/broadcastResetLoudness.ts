import { z } from 'zod'

import { requireRunning } from './requireRunning'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastResetLoudnessTool = defineTool({
  name: 'broadcast_reset_loudness',
  description:
    "Starts the broadcast mix's integrated loudness and loudness range again from now (at the start of a service).",
  input: z.object({}),
  permission: 'mixing.control',
  run: () => {
    requireRunning()
    return callBroadcast('resetLoudness')
  },
})
