import { z } from 'zod'

import { consoleAddressOf } from './consoleAddressOf'
import { deviceTypeArg, portArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { trackConsoles } from '../../mixers/changes/trackConsoles'
import { connectMixer } from '../connectMixer'
import { getActiveConsole } from '../getActiveConsole'
import { mixerWriter } from '../mixers/mixerWriter'

export const oscConnectDeviceTool = defineTool({
  name: 'osc_connect_device',
  description:
    'Connect a console: a saved one by its id (deviceId), or one at an address (saved now). It becomes the chosen console, connected again at every start; the one connected before is let go. Use deviceType "auto" to find out which console answers at the address. Returns the console and its connection\'s state.',
  input: z.object({
    deviceId: z
      .string()
      .optional()
      .describe('A saved console (osc_list_devices); else give its address'),
    deviceType: deviceTypeArg,
    ip: z
      .string()
      .optional()
      .describe(
        'IP address of the console, e.g. "192.168.1.100" (not needed for the practice mixer)',
      ),
    port: portArg,
    name: z
      .string()
      .optional()
      .describe('A name for a console saved now: "Main hall X32"'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId, name, ...address }, caller) => {
    const wanted =
      deviceId !== undefined
        ? { id: deviceId }
        : { ...(await consoleAddressOf(address)), name }
    await trackConsoles(mixerWriter(caller), () => connectMixer(wanted))
    return getActiveConsole()
  },
})
