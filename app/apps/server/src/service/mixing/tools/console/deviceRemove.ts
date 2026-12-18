import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeConsole } from '../removeConsole'

export const deviceRemoveTool = defineTool({
  name: 'device_remove',
  description:
    'Remove a saved console (device_list). The chosen console is disconnected first.',
  input: z.object({
    deviceId: z.string().describe('The console to remove (device_list)'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId }) => {
    await removeConsole(deviceId)
    return { removed: deviceId }
  },
})
