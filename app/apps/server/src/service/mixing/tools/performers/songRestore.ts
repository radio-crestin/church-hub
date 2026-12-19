import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { restoreBandSong } from '../../performers'

export const songRestoreTool = defineTool({
  name: 'song_restore',
  description:
    'Undo song_remove: put a song taken off a band moments ago back as it was (same id, its sound notes, saved channel settings and singer changes). Within 10 minutes of removing it; after that, add it again with song_set. Only when the user asked.',
  input: z.object({
    bandId: z.string().min(1).max(200),
    id: z
      .string()
      .min(1)
      .max(200)
      .describe('The band song id song_remove named ("song-12", "intro-jam")'),
  }),
  permission: 'mixing.setup',
  run: ({ bandId, id }) => restoreBandSong(bandId, id),
})
