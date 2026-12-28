import { z } from 'zod'

import { inputsArg } from './inputsArg'
import { mixerWriter } from './mixerWriter'
import { defineTool } from '../../mcp/defineTool'
import { createVirtualMixer } from '../../mixers/virtual/createVirtualMixer'

export const mixerCreateTool = defineTool({
  name: 'mixer_create',
  description:
    'Makes another virtual mixer, beside a connected console or with none: it mixes the inputs given (mixer_inputs) on ' +
    'this computer, for OBS, the stream or headphones. Each input becomes a channel. One virtual mixer is there from the ' +
    'start (id "virtual"), so make another only for another job. It starts switched off (broadcast_enable starts it; one ' +
    'plays at a time) and changes nothing on the console or in OBS. Set it up with the broadcast_* tools and its `mixer` ' +
    'id; rename it with device_update, remove it with device_remove. Logged in Changes: its undo removes it. (A console ' +
    'or the practice mixer is added with device_add.)',
  input: z.object({
    kind: z.literal('virtual').default('virtual'),
    name: z.string().optional().describe('Default: "Virtual mixer 2", 3, …'),
    inputs: inputsArg.optional(),
  }),
  permission: 'mixing.setup',
  run: ({ name, inputs }, caller) =>
    createVirtualMixer(mixerWriter(caller), { name, inputs }),
})
