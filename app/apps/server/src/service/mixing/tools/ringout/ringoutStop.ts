import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ringOutView } from '../../ringout/run/ringOutView'
import { stopRingOut } from '../../ringout/run/stopRingOut'

export const ringoutStopTool = defineTool({
  name: 'ringout_stop',
  description:
    'Stop the running ring-out at once: the gain goes back to where it started (the notches it put in stay; ringout_undo takes them out too). Returns the run as it ended, or running: false when none runs.',
  input: z.object({}),
  permission: 'mixing.control',
  run: async () => {
    const record = await stopRingOut()
    return record ? ringOutView(record) : { running: false }
  },
})
