import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { requireRunning } from './requireRunning'
import { atArg } from './schemas'
import { engineNode, nodeOf } from '../../broadcast/config/nodeOf'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastSoloTool = defineTool({
  name: 'broadcast_solo',
  description:
    'Solos a channel, group or effects bus of the broadcast mix on its monitor point (the headphones and phones that ' +
    'listen to the broadcast mix): before its fader (pfl) or after (afl). The stream itself never changes. exclusive: ' +
    'only this one; clear: no solo. Never saved, as on a console.',
  input: z.object({
    mixer: mixerArg,
    at: atArg.optional(),
    on: z.boolean().optional().describe('Default true'),
    exclusive: z.boolean().optional(),
    clear: z.boolean().optional(),
    mode: z.enum(['pfl', 'afl']).optional(),
  }),
  permission: 'mixing.control',
  run: ({ mixer, at, on, exclusive, clear, mode }) => {
    const mixerId = virtualMixerId(mixer)
    requireRunning(mixerId)
    const node = at
      ? engineNode(nodeOf(readBroadcast(mixerId).config, at))
      : undefined
    return callBroadcast('solo', {
      ...(node && { node }),
      on: on ?? true,
      ...(exclusive !== undefined && { exclusive }),
      ...(clear !== undefined && { clear }),
      ...(mode && { mode }),
    })
  },
})
