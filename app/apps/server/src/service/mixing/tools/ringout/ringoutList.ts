import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ringOutView } from '../../ringout/run/ringOutView'
import { listRingOuts } from '../../ringout/store/readRingOuts'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const ringoutListTool = defineTool({
  name: 'ringout_list',
  description:
    "A room's ring-outs, newest first: which mic into which mix, the notches, the gain before feedback, how it ended, and whether it was undone (state: running, done, undone, or interrupted when Church Hub stopped mid-run).",
  input: z.object({
    roomId: roomIdInput,
    limit: z.number().int().min(1).max(100).default(20),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId, limit }) =>
    listRingOuts(requireRoom(roomId).id, limit).map(ringOutView),
})
