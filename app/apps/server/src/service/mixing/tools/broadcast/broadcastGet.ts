import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastGetTool = defineTool({
  name: 'broadcast_get',
  description:
    "The broadcast mix's whole setup: channels (name, USB source, follow rule, strip: trim, polarity, delay, fader, pan, " +
    'group, sends; inserts), groups, effects buses, master (fader, inserts), loudness target, detection, profiles, rules ' +
    'and output; and its live state (enabled, leg on air, profile chosen by hand). broadcast_apply takes it back whole.',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ mixer }) => {
    const mixerId = virtualMixerId(mixer)
    return readBroadcast(mixerId)
  },
})
