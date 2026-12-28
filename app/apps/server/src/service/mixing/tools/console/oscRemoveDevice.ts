import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { trackConsoles } from '../../mixers/changes/trackConsoles'
import { mixerWriter } from '../mixers/mixerWriter'
import { removeConsole } from '../removeConsole'

export const oscRemoveDeviceTool = defineTool({
  name: 'osc_remove_device',
  description:
    'Forget a saved console: disconnect it first when it is the chosen one, then remove it from the saved consoles.',
  input: z.object({
    deviceId: z.string().describe('The console to forget (osc_list_devices)'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId }, caller) => {
    await trackConsoles(mixerWriter(caller), () => removeConsole(deviceId))
    return { removed: deviceId }
  },
})
