import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastOnAirTool = defineTool({
  name: 'broadcast_on_air',
  description:
    'Which leg of the broadcast mix goes out: "mix" (and it fails over to the backup by itself if a block comes late, ' +
    'coming back after 5 s steady), or "backup" (the plain leg from one or two inputs, held until "mix" is chosen). A ' +
    '10 ms crossfade; with OBS as the output, OBS switches inputs too. On air, only a person takes it to the backup.',
  input: z.object({ mixer: mixerArg, onAir: z.enum(['mix', 'backup']) }),
  permission: 'mixing.control',
  run: async ({ mixer, onAir }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, null),
      changes: [
        { target: broadcastTarget(mixerId), param: 'onAir', value: onAir },
      ],
    })
    return {
      ...writeResult(result),
      output: (await broadcastStatus(mixerId)).output,
    }
  },
})
