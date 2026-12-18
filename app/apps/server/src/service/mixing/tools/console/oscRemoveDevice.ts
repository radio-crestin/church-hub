import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeConsole } from '../removeConsole'

export const oscRemoveDeviceTool = defineTool({
  name: 'osc_remove_device',
  description:
    'Forget a saved console: disconnect it first when it is the chosen one, then remove it from the saved consoles.',
  input: z.object({
    deviceId: z.string().describe('The console to forget (osc_list_devices)'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId }) => {
    await removeConsole(deviceId)
    return { removed: deviceId }
  },
})
