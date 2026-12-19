import { z } from 'zod'

import { requireRunning } from './requireRunning'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

export const broadcastDiagnoseTool = defineTool({
  name: 'broadcast_diagnose',
  description:
    "Why a channel of the running broadcast mix is or isn't heard, step by step: its input level, the console having it " +
    'open, its follow rule, the profile, its fader and group, the Master, the leg on air.',
  input: z.object({
    channel: z.string().min(1).describe('The channel by name'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ channel }) => {
    requireRunning()
    const node = nodeOf(readBroadcast().config, channel)
    if (node.node !== 'channel')
      throw new MixingInputError(`"${channel}" is not a channel`)
    return callBroadcast<string[]>('diagnose', { channel: node.index })
  },
})
