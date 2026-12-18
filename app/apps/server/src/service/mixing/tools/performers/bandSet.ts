import { z } from 'zod'

import { targetSchema } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { setBand } from '../../performers'

export const bandSetTool = defineTool({
  name: 'band_set',
  description:
    'Add a band (give name) or change one (give id): its sound target, the reference for every song unless a song says otherwise. Members join with performer_set bandIds; songs with song_set.',
  input: z.object({
    id: z.string().max(200).min(1).optional(),
    name: z.string().max(200).trim().min(1).optional(),
    target: targetSchema.optional(),
  }),
  permission: 'mixing.setup',
  run: (input) => setBand(input),
})
