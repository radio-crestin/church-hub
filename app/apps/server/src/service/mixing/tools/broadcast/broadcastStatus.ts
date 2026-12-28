import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastStatusTool = defineTool({
  name: 'broadcast_status',
  description:
    "The broadcast mix: the livestream's own mix, made on this computer from the console's USB inputs, apart from the " +
    "hall's mix (the virtual mixer). Whether it runs and why not; health (CPU per block, slow blocks, overruns, latency); " +
    'loudness (momentary, short-term and integrated LUFS, range, true peak, against the target); per channel its source, ' +
    'follow rule, whether the console has it open, whether the profile allows it, on air, and peak in/out dB; bus levels; ' +
    "each insert's meters, CPU and latency; what it hears (speech, song, prayer); the profile and why; the output (leg on " +
    'air, feeds, failovers, OBS inputs); playback, solo and a render. Stopped: the setup only, nothing measured.',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ mixer }) => {
    const mixerId = virtualMixerId(mixer)
    return broadcastStatus(mixerId)
  },
})
