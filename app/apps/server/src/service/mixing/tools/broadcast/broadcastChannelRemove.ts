import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { withoutChannel } from '../../broadcast/config/withoutChannel'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

/** The parts of a setup that name channels: each its own change, and only when it changed. */
const PARTS = ['channels', 'detect', 'profiles'] as const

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
  run: async ({ mixer, channel }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const { config } = readBroadcast(mixerId)
    const { node, name } = nodeOf(config, channel)
    if (node !== 'channel') {
      throw new MixingInputError(`"${channel}" is not a channel`)
    }
    const next = withoutChannel(config, name)
    const target = broadcastTarget(mixerId)
    const changes = PARTS.map(
      (param): BroadcastValue => ({
        target,
        param,
        value: JSON.stringify(next[param]),
      }),
    ).filter(
      ({ value }, i) =>
        value !== JSON.stringify(config[PARTS[i] ?? 'channels']),
    )
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, null),
      changes,
    })
    return { ...writeResult(result), removed: name }
  },
})
