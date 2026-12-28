import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { channelPartChanges } from '../../broadcast/changes/channelPartChanges'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { nodeNames, nodeOf } from '../../broadcast/config/nodeOf'
import { renamedChannel } from '../../broadcast/config/renamedChannel'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastChannelRenameTool = defineTool({
  name: 'broadcast_channel_rename',
  description:
    'Gives a channel of a virtual mixer another name ("Pulpit mic"), in the profiles and the detection too. Its sound ' +
    "doesn't change.",
  input: z.object({
    mixer: mixerArg,
    channel: z.string().min(1).describe('The channel by its name now'),
    name: z.string().trim().min(1).max(60),
  }),
  permission: 'mixing.control',
  run: ({ mixer, channel, name: to }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { config } = readBroadcast(mixerId)
      const { node, name } = nodeOf(config, channel)
      if (node !== 'channel') {
        throw new MixingInputError(`"${channel}" is not a channel`)
      }
      const taken = nodeNames(config).find(
        (other) => other !== name && other.toLowerCase() === to.toLowerCase(),
      )
      if (taken !== undefined) {
        throw new MixingInputError(`This mixer already has "${taken}"`)
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes: channelPartChanges(
          broadcastTarget(mixerId),
          config,
          renamedChannel(config, name, to),
        ),
      })
      return { ...writeResult(result), renamed: { from: name, to } }
    }),
})
