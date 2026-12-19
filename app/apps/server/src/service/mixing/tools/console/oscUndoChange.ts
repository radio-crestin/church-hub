import { z } from 'zod'

import { undoChange } from '../../changes/undo/undoChange'
import { undoGroup } from '../../changes/undo/undoGroup'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

export const oscUndoChangeTool = defineTool({
  name: 'osc_undo_change',
  description:
    "Undo one logged change (changeId), or a whole change set (groupId), whoever made it, also one made on the desk: writes back what the console had before. The undo is logged too. A change is refused, with the reason, when the parameter moved since (`changed_since`, with what the console has now), it was undone already, or it can't be undone (skipped, or its value before isn't known); `force` undoes it anyway. A change the operator made is theirs: undo it, or force, only when they ask.",
  input: z.object({
    changeId: z
      .union([z.number().int(), z.string().regex(/^\d+$/)])
      .optional()
      .describe('A change id from osc_list_changes'),
    groupId: z
      .string()
      .optional()
      .describe('A change set from osc_list_changes, undone together'),
    force: z
      .boolean()
      .default(false)
      .describe('Undo even what moved since: only when the user asks'),
  }),
  permission: 'mixing.control',
  run: async ({ changeId, groupId, force }, caller) => {
    if ((changeId === undefined) === (groupId === undefined)) {
      throw new MixingInputError('Give a `changeId` or a `groupId`')
    }
    const options = { force, userId: caller.userId, agent: caller.agent }
    const result =
      changeId === undefined
        ? await undoGroup(groupId as string, options)
        : await undoChange(Number(changeId), options)
    if (!result)
      throw new MixingInputError('No such change, or nothing in it was applied')
    return result
  },
})
