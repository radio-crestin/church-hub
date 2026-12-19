import { z } from 'zod'

import { portArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { soloLoopInput } from '../../soloLoop/parseSoloLoop'
import { updateConsole } from '../updateConsole'

export const deviceUpdateTool = defineTool({
  name: 'device_update',
  description:
    'Rename a saved console, change its address (a new IP, port or kind), or set its solo loop (`soloLoop`: the Phones out cabled back into one or two inputs, so `listen` hears what is soloed; null removes it). The chosen console moved to a new address connects there, now and at every start. Once a loop is set, writes that would feed the phones back round (a loop channel on the main or a send, its input re-patched, the USB send carrying it moved) are refused unless confirmed.',
  input: z.object({
    deviceId: z.string().describe('The console to change (device_list)'),
    name: z.string().optional(),
    deviceType: z.enum(['x32', 'xair']).optional(),
    ip: z.string().optional().describe('Its new IP address'),
    port: portArg,
    soloLoop: soloLoopInput.nullable().optional(),
  }),
  permission: 'mixing.setup',
  run: ({ deviceId, name, deviceType, ip, port, soloLoop }) =>
    updateConsole(deviceId, {
      ...(name !== undefined && { name }),
      ...(deviceType !== undefined && { kind: deviceType }),
      ...(ip !== undefined && { host: ip }),
      ...(port !== undefined && { port }),
      ...(soloLoop !== undefined && { soloLoop }),
    }),
})
