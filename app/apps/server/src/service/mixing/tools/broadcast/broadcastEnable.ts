import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastEnableTool = defineTool({
  name: 'broadcast_enable',
  description:
    'Starts or stops the broadcast mix. Enabled, it runs while a console is connected (starting again with the app and ' +
    "after the console comes back); off, nothing of it runs. It reads the console's USB inputs on this computer, so the " +
    "hall's mix is never touched. On air, only a person stops it.",
  input: z.object({ mixer: mixerArg, enabled: z.boolean() }),
  permission: 'mixing.control',
  run: async ({ mixer, enabled }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const result = await applyBroadcastTracked({
      ...broadcastWriter(
        caller,
        enabled ? 'Broadcast mix on' : 'Broadcast mix off',
      ),
      changes: [
        { target: broadcastTarget(mixerId), param: 'enabled', value: enabled },
      ],
    })
    return { ...writeResult(result), status: await broadcastStatus(mixerId) }
  },
})
