import { z } from 'zod'

import { removeProfile } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentRemoveProfileTool = defineTool({
  name: 'equipment_remove_profile',
  description:
    "Delete a saved equipment profile. Removing the saved copy of a built-in model brings back the built-in values; the built-in models themselves can't be removed.",
  input: z.object({
    id: z.string().max(200).min(1).describe('Profile id or name'),
  }),
  permission: 'mixing.setup',
  run: ({ id }) => removeProfile(id),
})
