import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { undoCorrections } from '../../measure/corrections/undoCorrections'
import { measurementIdInput } from '../../measure/schemas'
import { roomIdInput } from '../../rooms/schemas'

export const measureUndoCorrectionsTool = defineTool({
  name: 'measure_undo_corrections',
  description:
    'Put back the console values measure_apply_corrections changed for a measurement: every apply of it undone through the change log as one undo, so each value gets what it had before the first. A value someone moved since is refused (`changed_since`, with what the console has now) unless forced.',
  input: z.object({
    roomId: roomIdInput,
    measurementId: measurementIdInput,
    force: z
      .boolean()
      .default(false)
      .describe(
        'Put back even the values moved since: only when the user agrees',
      ),
  }),
  permission: 'mixing.control',
  run: ({ roomId, measurementId, force }, caller) =>
    undoCorrections(
      roomId,
      measurementId,
      { force, userId: caller.userId, agent: caller.agent },
      caller,
    ),
})
