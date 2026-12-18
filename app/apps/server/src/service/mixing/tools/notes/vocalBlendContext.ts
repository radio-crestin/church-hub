import { z } from 'zod'

import { bandIdField, bandSongIdField, songIdField } from './noteInputs'
import { defineTool } from '../../mcp/defineTool'
import { vocalBlendContext } from '../../notes'

export const vocalBlendContextTool = defineTool({
  name: 'vocal_blend_context',
  description:
    "Everything the vocal-blend playbook reads first, in one call: who sings on which mic and channel (the stage's performers, for this song or event when given; room_set_singer stand-ins included), each voice's profile with a starting point (high-pass by voice type, EQ for its problem areas, compression for how they sing, de-ess, gate), each mic's library profile, the sound notes about every singer, the band and the song, the settings saved last time, the band's or song's target, the guitars and keys to carve space against, and guessedSingers: channels named like a voice that no performer sings into yet. `warnings` says what is missing.",
  input: z.object({
    roomId: z
      .string()
      .min(1)
      .optional()
      .describe('The room (default and only one for now: "main")'),
    bandId: bandIdField,
    songId: songIdField,
    bandSongId: bandSongIdField,
    event: z.string().optional().describe('The service or rehearsal'),
    noteLimit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe('Newest notes per subject (default 20)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: (query) => vocalBlendContext(query),
})
