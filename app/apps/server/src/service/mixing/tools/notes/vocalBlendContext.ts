import { z } from 'zod'

import { bandIdField, songIdField } from './noteInputs'
import { defineTool } from '../../mcp/defineTool'
import { vocalBlendContext } from '../../notes'

export const vocalBlendContextTool = defineTool({
  name: 'vocal_blend_context',
  description:
    "Everything the vocal-blend playbook reads first, in one call: the room, the song (a Church Hub song), the console's channels that look like voices (by their names: lead, backing, choir, speaker) with their fader, mute and sound notes, the guitars and keys to carve space against, and the band's and the song's sound notes. Church Hub has no performers, mics or bands yet: singers are guessed from channel names, and `warnings` says what is missing.",
  input: z.object({
    roomId: z
      .string()
      .min(1)
      .optional()
      .describe('The room (default and only one for now: "main")'),
    bandId: bandIdField,
    songId: songIdField,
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
