import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeBand } from '../../performers'

export const bandRemoveTool = defineTool({
  name: 'band_remove',
  description:
    "Remove a band with its songs, the sound notes about it and its songs, the channel settings saved for its songs and the singer changes for them (its members stay, and the library's songs). Only when the user asked.",
  input: z.object({
    bandId: z.string().max(200).min(1),
    confirm: z.literal(true),
  }),
  permission: 'mixing.setup',
  run: ({ bandId }) => removeBand(bandId),
})
