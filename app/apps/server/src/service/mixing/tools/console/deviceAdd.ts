import { z } from 'zod'

import { consoleAddressOf } from './consoleAddressOf'
import { deviceTypeArg, portArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { addConsole } from '../addConsole'

export const deviceAddTool = defineTool({
  name: 'device_add',
  description:
    'Save a console by its address and a name, without connecting it (osc_connect_device connects it). deviceType "auto" asks the address which console answers, so the console must be on.',
  input: z.object({
    ip: z
      .string()
      .optional()
      .describe(
        'The console\'s IP address, e.g. "192.168.1.50" (not needed for the practice mixer)',
      ),
    deviceType: deviceTypeArg,
    port: portArg,
    name: z
      .string()
      .optional()
      .describe('Defaults to the kind: "X32", "X Air"'),
  }),
  permission: 'mixing.setup',
  run: async ({ name, ...address }) =>
    addConsole({ ...(await consoleAddressOf(address)), name }),
})
