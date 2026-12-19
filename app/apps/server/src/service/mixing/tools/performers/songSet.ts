import { z } from 'zod'

import { targetSchema } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { setBandSong } from '../../performers'

export const songSetTool = defineTool({
  name: 'song_set',
  description:
    'Add a song to a band or change one. Give songId to link a Church Hub song (its title, key and tempo come from the song library); give name (with key and tempoBpm) only for a sound-only song that is not in the library. target overrides the band\'s where this song differs ("backing as loud as the lead in the last chorus"). To change a song, give id (from band_get) or its songId.',
  input: z.object({
    bandId: z.string().max(200).min(1),
    id: z
      .string()
      .max(200)
      .min(1)
      .optional()
      .describe('The band song to change'),
    songId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe('A Church Hub song to link'),
    name: z
      .string()
      .max(200)
      .trim()
      .min(1)
      .optional()
      .describe("A sound-only song's name"),
    key: z
      .string()
      .max(200)
      .trim()
      .nullable()
      .optional()
      .describe("A sound-only song's key"),
    tempoBpm: z
      .number()
      .min(30)
      .max(300)
      .nullable()
      .optional()
      .describe("A sound-only song's tempo"),
    target: targetSchema.optional(),
  }),
  permission: 'mixing.setup',
  run: ({ bandId, ...input }) => setBandSong(bandId, input),
})
