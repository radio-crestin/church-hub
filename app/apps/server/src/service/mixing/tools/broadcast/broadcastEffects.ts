import { z } from 'zod'

import { describeEffects } from '../../hostfx/effects/describeEffects'
import { defineTool } from '../../mcp/defineTool'
import { EFFECT_CATEGORIES } from '../hostFx/effectSchemas'

export const broadcastEffectsTool = defineTool({
  name: 'broadcast_effects',
  description:
    "The effects a broadcast mix insert can be: the computer's built-in effects (Host FX's), with id, what each is for, " +
    'how to use it live, parameters (range, unit, what each does; meters are read-only) and presets. Installed plug-ins ' +
    'are not offered here: the broadcast mix runs only built-in effects, which never stall a block.',
  input: z.object({
    category: z
      .enum(EFFECT_CATEGORIES)
      .optional()
      .describe('Only this kind of effect'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ category }) => ({ effects: describeEffects(category) }),
})
