import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { channelPartChanges } from '../../broadcast/changes/channelPartChanges'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { withoutChannel } from '../../broadcast/config/withoutChannel'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastChannelRemoveTool = defineTool({
  name: 'broadcast_channel_remove',
  description:
    'Takes a channel off a virtual mixer, with its effects and its place in the profiles and the detection; one undo ' +
    "brings all of it back. On air, only a person changes a mixer's inputs.",
  input: z.object({
    mixer: mixerArg,
    channel: z.string().min(1).describe('The channel by name'),
  }),
  permission: 'mixing.control',
  run: ({ mixer, channel }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { config } = readBroadcast(mixerId)
      const { node, name } = nodeOf(config, channel)
      if (node !== 'channel') {
        throw new MixingInputError(`"${channel}" is not a channel`)
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes: channelPartChanges(
          broadcastTarget(mixerId),
          config,
          withoutChannel(config, name),
        ),
      })
      return { ...writeResult(result), removed: name }
    }),
})
