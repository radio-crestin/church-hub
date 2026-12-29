import { z } from 'zod'

import { getAppliedGroup } from '../../changes/log/getAppliedGroup'
import { getChange } from '../../changes/log/getChange'
import { undoChange } from '../../changes/undo/undoChange'
import { undoGroup } from '../../changes/undo/undoGroup'
import { MixingInputError } from '../../console/mixingErrors'
import { requireSetupPermission } from '../../console/requireSetupPermission'
import { defineTool } from '../../mcp/defineTool'

export const oscUndoChangeTool = defineTool({
  name: 'osc_undo_change',
  description:
    "Undo one logged change (changeId), or a whole change set (groupId), whoever made it, also one made on the desk: writes back what the console had before (an effect's type change with the settings its new effect reset, `resetOf`). The undo is logged too. A change is refused, with the reason, when the parameter moved since (`changed_since`, with what the console has now), it was undone already, or it can't be undone (skipped, or its value before isn't known); `force` undoes it anyway. A change the operator made is theirs: undo it, or force, only when they ask.",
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
    confirm: z
      .boolean()
      .optional()
      .describe(
        'Only after the person said yes: undoes a solo while someone is on the headphones or a service is live, and what the solo loop guard refused',
      ),
  }),
  permission: 'mixing.control',
  run: async ({ changeId, groupId, force, confirm }, caller) => {
    if ((changeId === undefined) === (groupId === undefined)) {
      throw new MixingInputError('Give a `changeId` or a `groupId`')
    }
    // An undo writes back what the changes replaced: it needs what writing them needs.
    const changes =
      changeId === undefined
        ? getAppliedGroup(groupId as string)
        : [getChange(Number(changeId))].filter((c) => c !== null)
    requireSetupPermission(
      changes.map(({ change }) => change),
      caller.permissions,
    )
    const options = {
      force,
      userId: caller.userId,
      agent: caller.agent,
      confirmSoloLoop: confirm === true,
    }
    const result =
      changeId === undefined
        ? await undoGroup(groupId as string, options)
        : await undoChange(Number(changeId), options)
    if (!result)
      throw new MixingInputError('No such change, or nothing in it was applied')
    return result
  },
})
