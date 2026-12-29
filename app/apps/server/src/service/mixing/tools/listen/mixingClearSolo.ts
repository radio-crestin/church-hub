import { z } from 'zod'

import { clearSolo } from '../../listen/clearSolo'
import { defineTool } from '../../mcp/defineTool'

export const mixingClearSoloTool = defineTool({
  name: 'mixing_clear_solo',
  description:
    "The console's Clear solo: a listen on now ends (its solos go back first), then every solo switch still on goes off, as one change-log group (undo solos them again). Returns how many it turned off. Whoever wears the phones loses what they hear: refused to an agent while someone has something soloed or a service is live, until the person said yes (personAgreed).",
  input: z.object({
    personAgreed: z
      .boolean()
      .default(false)
      .describe(
        'The person said yes to it now, while the headphones are in use or a service is live. Never without asking them',
      ),
  }),
  permission: 'mixing.control',
  run: ({ personAgreed }, caller) =>
    clearSolo({ userId: caller.userId, agent: caller.agent }, personAgreed),
})
