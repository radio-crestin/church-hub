import { z } from 'zod'

import { bandSongRef, roomIdField } from './performerInputs'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { requireBandSong, requirePerformer, songKey } from '../../performers'
import { setSingerChange } from '../../stage'

export const roomSetSingerTool = defineTool({
  name: 'room_set_singer',
  description:
    'Someone other than the usual singer on a mic for one song (bandId + songId) or one event ("Christmas service"); performerId null puts the usual singer back. vocal_blend_context with that song or event then uses them.',
  input: z.object({
    roomId: roomIdField,
    micId: z.string().max(200).min(1),
    performerId: z.string().max(200).min(1).nullable(),
    bandId: z.string().max(200).min(1).optional(),
    songId: bandSongRef.optional(),
    event: z.string().max(200).trim().min(1).optional(),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, micId, performerId, bandId, songId, event }) => {
    if (performerId) requirePerformer(performerId)
    if (songId !== undefined && !bandId)
      throw new MixingInputError('A song needs its bandId')
    const song =
      bandId && songId !== undefined
        ? songKey(bandId, requireBandSong(bandId, songId).id)
        : undefined
    const room = requireRoom(roomId)
    return {
      roomId: room.id,
      ...setSingerChange(room.id, { micId, performerId, song, event }),
    }
  },
})
