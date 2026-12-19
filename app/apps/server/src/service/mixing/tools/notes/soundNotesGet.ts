import { z } from 'zod'

import {
  bandIdField,
  bandSongIdField,
  NOTES,
  performerIdField,
  songIdField,
  stripField,
} from './noteInputs'
import { defineTool } from '../../mcp/defineTool'
import { listSoundNotes, stripKey } from '../../notes'

export const soundNotesGetTool = defineTool({
  name: 'sound_notes_get',
  description: `Read sound notes, oldest first: on a strip, about a song, a performer or a band, in a room, or between two moments. Every filter given must match; none gives every note. ${NOTES}`,
  input: z.object({
    strip: stripField,
    songId: songIdField,
    performerId: performerIdField,
    bandId: bandIdField,
    bandSongId: bandSongIdField,
    roomId: z
      .string()
      .min(1)
      .optional()
      .describe('Only notes written in this room ("main")'),
    from: z.number().int().optional().describe('From this moment (unix ms)'),
    to: z.number().int().optional().describe('Up to this moment (unix ms)'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .optional()
      .describe('The newest this many'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ strip, ...query }) =>
    listSoundNotes({
      ...query,
      ...(strip !== undefined && { strip: stripKey(strip) }),
    }),
})
