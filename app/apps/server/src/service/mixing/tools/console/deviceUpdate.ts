import { z } from 'zod'

import { portArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { updateConsole } from '../updateConsole'

export const deviceUpdateTool = defineTool({
  name: 'device_update',
  description:
    'Rename a saved console, or change its address (a new IP, port or kind). The chosen console moved to a new address connects there, now and at every start.',
  input: z.object({
    deviceId: z.string().describe('The console to change (device_list)'),
    name: z.string().optional(),
    deviceType: z.enum(['x32', 'xair']).optional(),
    ip: z.string().optional().describe('Its new IP address'),
    port: portArg,
  }),
  permission: 'mixing.setup',
  run: ({ deviceId, name, deviceType, ip, port }) =>
    updateConsole(deviceId, {
      ...(name !== undefined && { name }),
      ...(deviceType !== undefined && { kind: deviceType }),
      ...(ip !== undefined && { host: ip }),
      ...(port !== undefined && { port }),
    }),
})
