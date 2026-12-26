import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { MAX_CHANNELS } from '../../broadcast/defaults'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { inputStrips } from '../../mixers/inputs/inputStrips'
import { listMixerInputs } from '../../mixers/inputs/listMixerInputs'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { inputsArg } from '../mixers/inputsArg'

export const broadcastChannelAddTool = defineTool({
  name: 'broadcast_channel_add',
  description:
    'Adds sound inputs to a virtual mixer (mixer_inputs lists them): each becomes a channel at 0 dB, heard at once when ' +
    "the mixer plays. A running mixer opens the card and goes on without a gap. On air, only a person changes a mixer's " +
    'inputs.',
  input: z.object({ mixer: mixerArg, inputs: inputsArg.min(1) }),
  permission: 'mixing.control',
  run: async ({ mixer, inputs }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const { config } = readBroadcast(mixerId)
    const nodes = [
      ...config.channels,
      ...config.groups,
      ...config.fx,
      config.master,
    ].map((node) => node.name)
    const added = inputStrips(inputs, await listMixerInputs(), nodes)
    const channels = [...config.channels, ...added]
    if (channels.length > MAX_CHANNELS) {
      throw new MixingInputError(
        `A virtual mixer has at most ${MAX_CHANNELS} channels: this would make ${channels.length}`,
      )
    }
    const names = added.map((strip) => strip.name)
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, null),
      changes: [
        {
          target: broadcastTarget(mixerId),
          param: 'channels',
          value: JSON.stringify(channels),
        },
      ],
    })
    return { ...writeResult(result), added: names }
  },
})
