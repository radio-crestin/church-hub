import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { findPerformer } from '../../performers'
import { inputConflicts, readStage } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const stageGetTool = defineTool({
  name: 'stage_get',
  description:
    "The whole stage at once, without asking the console anything: every mic and source with the channel it feeds, who usually stands at which mic and plays what (with their names), the singer changes for a song or an event, and the channels two things are wired to (conflicts). room_find_input goes deeper on one channel; room_list_inputs reads the console's channels live.",
  input: z.object({ roomId: roomIdField }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId }) => {
    const room = requireRoom(roomId)
    const stage = readStage(room.id)
    const ids = new Set([
      ...stage.performers.map((l) => l.performerId),
      ...stage.singerChanges.map((c) => c.performerId),
    ])
    return {
      room,
      ...stage,
      people: [...ids].flatMap((id) => {
        const p = findPerformer(id)
        return p ? [{ id: p.id, name: p.name, role: p.role }] : []
      }),
      conflicts: inputConflicts(stage),
    }
  },
})
