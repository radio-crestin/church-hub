import { z } from 'zod'

import { roomIdField } from './performerInputs'
import { lastSetupMonitor } from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'
import { importFromRoom, planImportFromRoom } from '../../performers'

export const performerImportFromRoomTool = defineTool({
  name: 'performer_import_from_room',
  description:
    "Make performers out of the stage's vocalist sources: one per singer source no performer stands at, with the name the stage uses, a role from that name, their stage mics and the monitor bus the last console setup gave them. dryRun (the default) only lists them: show that list to the user and ask before creating anyone. A performer of the same name already in the book is linked to the stage, not made twice; voice type and problem areas stay empty, and vocal_blend_context asks the user for them.",
  input: z.object({
    roomId: roomIdField,
    dryRun: z
      .boolean()
      .default(true)
      .describe(
        'Only list what would be created; false creates and links them',
      ),
    sourceIds: z
      .array(z.string().max(200))
      .max(100)
      .optional()
      .describe(
        'Only these vocalist sources (or performer ids); all of them when left out',
      ),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, dryRun, sourceIds }) => {
    if (dryRun) {
      const plan = planImportFromRoom(roomId, lastSetupMonitor)
      return {
        dryRun: true,
        ...plan,
        next: plan.proposals.length
          ? 'Show this list to the user. With their yes, call again with dryRun: false.'
          : 'Nothing to do.',
      }
    }
    return {
      dryRun: false,
      ...importFromRoom(roomId, sourceIds, lastSetupMonitor),
    }
  },
})
