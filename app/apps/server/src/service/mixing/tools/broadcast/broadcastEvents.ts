import { z } from 'zod'

import { broadcastEvents } from '../../broadcast/events/broadcastEvents'
import { defineTool } from '../../mcp/defineTool'

export const broadcastEventsTool = defineTool({
  name: 'broadcast_events',
  description:
    "The broadcast mix's log, oldest first: started and stopped, setups applied, the console opening and closing " +
    'channels, restarts, errors, what it hears, profile switches, the leg on air, output and playback. Kept in memory ' +
    'since the app started (the last 2000).',
  input: z.object({
    minutes: z
      .number()
      .int()
      .min(1)
      .max(10_000)
      .optional()
      .describe('How far back; default 60'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ minutes }) => broadcastEvents(minutes ?? 60),
})
