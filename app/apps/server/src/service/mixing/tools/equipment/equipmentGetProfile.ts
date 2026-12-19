import { z } from 'zod'

import { getProfile } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentGetProfileTool = defineTool({
  name: 'equipment_get_profile',
  description:
    "Get an equipment profile, built-in or saved, with all its datasheet values (and a measurement mic's calibration summary).",
  input: z.object({
    id: z
      .string()
      .max(200)
      .min(1)
      .describe('Profile id or name: "shure-sm58", "SM58"'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id }) => getProfile(id),
})
