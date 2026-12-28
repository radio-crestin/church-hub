import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { atArg, gestureArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastBusSetTool = defineTool({
  name: 'broadcast_bus_set',
  description:
    'The fader of a group, an effects bus or the Master of the broadcast mix, smoothed. While on air the assistant never ' +
    'pulls the Master down, and moves at most 10 dB a step.',
  input: z.object({
    mixer: mixerArg,
    at: atArg,
    faderDb: z.number().min(-90).max(24),
    gesture: gestureArg,
  }),
  permission: 'mixing.control',
  run: ({ mixer, at, faderDb, gesture }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const node = nodeOf(readBroadcast(mixerId).config, at)
      if (node.node === 'channel') {
        throw new MixingInputError(
          `"${at}" is a channel: broadcast_channel_set sets it`,
        )
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null, gesture),
        changes: [
          {
            target: broadcastTarget(mixerId, node),
            param: 'faderDb',
            value: faderDb,
          },
        ],
      })
      return { ...writeResult(result), at: node.name, faderDb }
    }),
})
