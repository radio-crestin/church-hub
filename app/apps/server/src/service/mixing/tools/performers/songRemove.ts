import { z } from 'zod'

import { bandSongRef } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { removeBandSong } from '../../performers'

export const songRemoveTool = defineTool({
  name: 'song_remove',
  description:
    "Take a song off a band, with the band's sound notes about it (the song stays in the library). Only when the user asked.",
  input: z.object({
    bandId: z.string().min(1),
    songId: bandSongRef,
    confirm: z.literal(true),
  }),
  permission: 'mixing.setup',
  run: ({ bandId, songId }) => removeBandSong(bandId, songId),
})
