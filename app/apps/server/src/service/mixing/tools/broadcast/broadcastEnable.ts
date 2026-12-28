import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { whyNotToHear } from './whyNotToHear'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { defineTool } from '../../mcp/defineTool'
import { mixerReason } from '../../mixers/changes/mixerReasons'
import { findVirtualMixer } from '../../mixers/virtual/findVirtualMixer'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastEnableTool = defineTool({
  name: 'broadcast_enable',
  description:
    "Switches a virtual mixer's mix on or off. One plays at a time: switching another on takes over, with the output " +
    "that was playing. On, it starts again with the app; a mixer that takes only the console's inputs runs while the " +
    "console is connected, one with inputs of this computer always. Off, nothing of it runs. The hall's mix is never " +
    'touched. On air, only a person stops it. `toHear`: started only to be heard on a device, so refused when its ' +
    'output would send it to OBS or the stream, or another plays.',
  input: z.object({
    mixer: mixerArg,
    enabled: z.boolean(),
    toHear: z.boolean().optional(),
  }),
  permission: 'mixing.control',
  run: async ({ mixer, enabled, toHear }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const why = enabled && toHear ? whyNotToHear(mixerId) : null
    if (why) throw why
    const result = await applyBroadcastTracked({
      ...broadcastWriter(
        caller,
        mixerReason(enabled ? 'on' : 'off', findVirtualMixer(mixerId)),
      ),
      changes: [
        { target: broadcastTarget(mixerId), param: 'enabled', value: enabled },
      ],
    })
    return { ...writeResult(result), status: await broadcastStatus(mixerId) }
  },
})
