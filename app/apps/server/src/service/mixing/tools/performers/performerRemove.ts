import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removePerformer } from '../../performers'

export const performerRemoveTool = defineTool({
  name: 'performer_remove',
  description:
    'Remove a performer for good: off the stage, out of their bands, with their saved settings and the sound notes only about them (notes about a song, band or strip stay). Only when the user asked; to take someone off the stage use room_unlink_performer.',
  input: z.object({
    performerId: z.string().max(200).min(1),
    confirm: z.literal(true),
  }),
  permission: 'mixing.setup',
  run: ({ performerId }) => removePerformer(performerId),
})
