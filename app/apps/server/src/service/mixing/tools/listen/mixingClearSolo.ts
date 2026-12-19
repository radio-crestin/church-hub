import { z } from 'zod'

import { clearSolo } from '../../listen/clearSolo'
import { defineTool } from '../../mcp/defineTool'

export const mixingClearSoloTool = defineTool({
  name: 'mixing_clear_solo',
  description:
    "The console's Clear solo: a listen on now ends (its solos go back first), then every solo switch still on goes off, as one change-log group (undo solos them again). Returns how many it turned off. Whoever wears the phones loses what they hear: ask first during a service.",
  input: z.object({}),
  permission: 'mixing.control',
  run: (_input, caller) =>
    clearSolo({ userId: caller.userId, agent: caller.agent }),
})
