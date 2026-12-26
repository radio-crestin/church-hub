import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { signalSyncTest } from '../../obs/run/signalSyncTest'

export const obsSyncSignalTool = defineTool({
  name: 'obs_sync_signal',
  description:
    'For Church Hub\'s own flash screen: "ready" when it is about to flash (OBS starts recording, the answer says go and gives the pattern), "switch" at the switchAtMs of the pattern (the other sound of the mixer takes over), "done" after the last flash, ' +
    '"cancel" to stop. Agents leave this to the app and the flash page.',
  input: z.object({ event: z.enum(['ready', 'switch', 'done', 'cancel']) }),
  permission: 'mixing.control',
  run: ({ event }) => signalSyncTest(event),
})
