import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listMixerInputs } from '../../mixers/inputs/listMixerInputs'

export const mixerInputsTool = defineTool({
  name: 'mixer_inputs',
  description:
    'What a virtual mixer can take in: the connected console over USB (`kind: console`, its inputs named as on the ' +
    "console), and this computer's own sound inputs (`microphone`, `line`: left and right, `card`: a USB interface), " +
    'each with the channels it would make. No console is needed. Pass their `device.id` (or "console") to mixer_create ' +
    'or broadcast_channel_add.',
  input: z.object({
    refresh: z
      .boolean()
      .default(false)
      .describe('Look again, after something was plugged in'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ refresh }) => ({ inputs: await listMixerInputs(refresh) }),
})
