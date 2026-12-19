import { z } from 'zod'

import { performerBrief } from './performerBrief'
import { roomIdField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { listPerformers } from '../../performers'
import { readStage, stageOf } from '../../stage'

export const performerListTool = defineTool({
  name: 'performer_list',
  description:
    'The performers (singers, choir, preachers, players): the ones on the stage with the mics (and channels) they sing into, the instruments they play and their latest sound note, then the others not on the stage yet. Also any singer changes (someone else on a mic for a song or an event).',
  input: z.object({ roomId: roomIdField }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId }) => {
    const room = requireRoom(roomId)
    const stage = readStage(room.id)
    const all = listPerformers()
    const onStage = all.filter((p) =>
      stage.performers.some((l) => l.performerId === p.id),
    )
    return {
      roomId: room.id,
      performers: onStage.map((p) => ({
        ...performerBrief(p),
        ...stageOf(stage, p.id),
      })),
      notInRoom: all
        .filter((p) => !onStage.includes(p))
        .map((p) => ({ id: p.id, name: p.name, role: p.role })),
      ...(stage.singerChanges.length > 0 && {
        singerChanges: stage.singerChanges,
      }),
    }
  },
})
