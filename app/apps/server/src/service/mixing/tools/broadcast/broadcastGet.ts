import { z } from 'zod'

import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastGetTool = defineTool({
  name: 'broadcast_get',
  description:
    "The broadcast mix's whole setup: channels (name, USB source, follow rule, strip: trim, polarity, delay, fader, pan, " +
    'group, sends; inserts), groups, effects buses, master (fader, inserts), loudness target, detection, profiles, rules ' +
    'and output; and its live state (enabled, leg on air, profile chosen by hand). broadcast_apply takes it back whole.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => readBroadcast(),
})
