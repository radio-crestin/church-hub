import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { addPracticeConsole } from '../addPracticeConsole'
import { updateConsole } from '../updateConsole'

export const deviceAddSoftwareMixerTool = defineTool({
  name: 'device_add_software_mixer',
  description:
    "Save Church Hub's practice mixer: an offline X32 built in, with a small band patched in, that takes every change and makes believable meters, for trying things without a real console. There is one per computer: when it is saved already, this returns it. Connect it with osc_connect_device.",
  input: z.object({
    name: z.string().optional().describe('Defaults to "Practice mixer"'),
  }),
  permission: 'mixing.setup',
  run: ({ name }) => {
    const saved = addPracticeConsole()
    return name === undefined ? saved : updateConsole(saved.id, { name })
  },
})
