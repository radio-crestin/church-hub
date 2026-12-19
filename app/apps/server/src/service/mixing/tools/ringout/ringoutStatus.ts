import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { activeRingOut } from '../../ringout/run/activeRingOut'
import { ringOutView } from '../../ringout/run/ringOutView'
import { RING_OUT_TIMEOUT_MS } from '../../ringout/run/startRingOut'

export const ringoutStatusTool = defineTool({
  name: 'ringout_status',
  description:
    'The ring-out running now, if any: which mic into which mix, the gain now, the last step heard (its level and rings), the rings and notches so far, and when it stops by itself.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => {
    const run = activeRingOut()
    if (!run) return { running: false }
    return {
      running: true,
      ...ringOutView(run.record),
      progress: run.progress,
      stopsAt: new Date(
        run.record.startedAt + RING_OUT_TIMEOUT_MS,
      ).toISOString(),
    }
  },
})
