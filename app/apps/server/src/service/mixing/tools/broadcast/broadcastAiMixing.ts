import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { aiMixingCopyStatus } from '../../broadcast/aiMixing/aiMixingCopyStatus'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastAiMixingTool = defineTool({
  name: 'broadcast_ai_mixing',
  description:
    "Whether AI Mixing's virtual mixer (the older, separate program) can be copied into a virtual mixer: `offered` " +
    'while that mixer is empty and this computer used AI Mixing, `why` it cannot be copied now (null: it can), and when ' +
    'it was `copied` (`left` is what of it did not come). broadcast_ai_mixing_copy copies it.',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ mixer }) => aiMixingCopyStatus(virtualMixerId(mixer)),
})
