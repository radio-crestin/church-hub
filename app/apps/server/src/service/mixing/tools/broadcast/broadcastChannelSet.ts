import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { followArg, gestureArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { nodeOf, partOf } from '../../broadcast/config/nodeOf'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import type { Strip } from '../../broadcast/types'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

const FIELDS = [
  'trimDb',
  'invert',
  'delayMs',
  'faderDb',
  'pan',
  'group',
  'follow',
] as const

export const broadcastChannelSetTool = defineTool({
  name: 'broadcast_channel_set',
  description:
    'One channel of the broadcast mix: trim, polarity, delay (to line a mic up with another), fader, pan, the group it ' +
    'feeds (by name), its sends to the effects buses (bus name → dB; −90 is off) and its follow rule. All optional; only ' +
    'what is given changes, smoothed, without a click. Each field is its own change on the virtual mixer. While on air, ' +
    "the assistant's changes keep the console's rules: never a preacher's channel pulled down or off, at most 10 dB a step.",
  input: z.object({
    mixer: mixerArg,
    channel: z.string().min(1).describe('The channel by name'),
    trimDb: z.number().min(-40).max(40).optional(),
    invert: z.boolean().optional().describe('Flip its polarity'),
    delayMs: z.number().min(0).max(500).optional(),
    faderDb: z.number().min(-90).max(24).optional(),
    pan: z
      .number()
      .min(-1)
      .max(1)
      .optional()
      .describe('−1 left, 0 centre, 1 right'),
    group: z.string().min(1).optional().describe('The group it feeds, by name'),
    sends: z
      .record(z.string(), z.number().min(-90).max(10))
      .optional()
      .describe('Effects bus name → send level, dB'),
    follow: followArg.optional(),
    gesture: gestureArg,
  }),
  permission: 'mixing.control',
  run: (input, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(input.mixer)
      const { config } = readBroadcast(mixerId)
      const at = nodeOf(config, input.channel)
      if (at.node !== 'channel') {
        throw new MixingInputError(
          `"${input.channel}" is not a channel: broadcast_bus_set sets a bus`,
        )
      }
      const target = broadcastTarget(mixerId, at)
      const changes: BroadcastValue[] = FIELDS.flatMap((param) =>
        input[param] === undefined
          ? []
          : [{ target, param, value: input[param] }],
      )
      for (const [bus, db] of Object.entries(input.sends ?? {})) {
        const fx = nodeOf(config, bus)
        if (fx.node !== 'fx')
          throw new MixingInputError(`"${bus}" is not an effects bus`)
        changes.push({ target, param: `send/${fx.name}`, value: db })
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null, input.gesture),
        changes,
      })
      const channel = partOf(readBroadcast(mixerId).config, at) as Strip
      return {
        ...writeResult(result),
        channel: channel.name,
        strip: channel.strip,
        follow: channel.follow,
      }
    }),
})
