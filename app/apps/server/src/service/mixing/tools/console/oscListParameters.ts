import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { listParameters } from '../listParameters'

export const oscListParametersTool = defineTool({
  name: 'osc_list_parameters',
  description:
    "The parameters a console has, with their OSC address, description, type and range, and unit: the chosen console's, or a kind's. Use `section` to narrow them.",
  input: z.object({
    deviceId: deviceIdArg,
    section: z
      .string()
      .optional()
      .describe(
        'Only those under a section, e.g. "ch/01/eq" for channel 1\'s EQ, "ch/01", "fx"',
      ),
    deviceType: z
      .enum(['x32', 'xair', 'practice'])
      .optional()
      .describe("A kind's parameters, with no console connected"),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, section, deviceType }) => {
    checkDeviceId(deviceId)
    return listParameters(section, deviceType)
  },
})
