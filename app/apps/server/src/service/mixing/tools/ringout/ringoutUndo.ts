import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { undoRingOut } from '../../ringout/run/undoRingOut'

export const ringoutUndoTool = defineTool({
  name: 'ringout_undo',
  description:
    'Put back what a ring-out changed, as one undo: the gain it raised first, then the EQ bands as they were before its notches. A value someone moved since is refused (`changed_since`) unless forced. An `interrupted` ring-out (Church Hub stopped mid-run) may have left the gain up: undo it.',
  input: z.object({
    ringOutId: z.string().min(1).describe('From ringout_run or ringout_list'),
    force: z
      .boolean()
      .default(false)
      .describe(
        'Put back even the values moved since: only when the user agrees',
      ),
  }),
  permission: 'mixing.control',
  run: ({ ringOutId, force }, caller) =>
    undoRingOut(
      ringOutId,
      { force, userId: caller.userId, agent: caller.agent },
      caller,
    ),
})
