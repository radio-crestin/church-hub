import { z } from 'zod'

import { noteLimitField, roomIdField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { listSoundNotes } from '../../notes'
import {
  findBand,
  listPerformerSettings,
  requirePerformer,
} from '../../performers'
import { readStage, stageOf } from '../../stage'
import { NOTES } from '../notes/noteInputs'

export const performerGetTool = defineTool({
  name: 'performer_get',
  description: `One performer in full: role, the Church Hub user they are (when linked), voice (type, level, problem areas, mic technique), monitor wishes, bands, the mics, channels and instruments they use on the stage, the settings saved for them (a readable summary per channel and song) and their latest sound notes (soundNotes). ${NOTES}`,
  input: z.object({
    performerId: z.string().max(200).min(1),
    roomId: roomIdField,
    noteLimit: noteLimitField,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ performerId, roomId, noteLimit }) => {
    const performer = requirePerformer(performerId)
    const room = requireRoom(roomId)
    const stage = readStage(room.id)
    const onStage = stage.performers.some((l) => l.performerId === performerId)
    return {
      ...performer,
      lastSettings: listPerformerSettings(performerId).map(
        ({ lines: _lines, ...rest }) => rest,
      ),
      bands: performer.bandIds.flatMap((id) => {
        const band = findBand(id)
        return band
          ? [{ id: band.id, name: band.name, target: band.target }]
          : []
      }),
      rooms: onStage
        ? [{ roomId: room.id, name: room.name, ...stageOf(stage, performerId) }]
        : [],
      ...(!onStage && {
        note: `Not on the stage of "${room.name}" yet: room_link_performer`,
      }),
      soundNotes: listSoundNotes({ performerId, limit: noteLimit ?? 30 }),
    }
  },
})
