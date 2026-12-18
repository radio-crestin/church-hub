import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { targetKeyInput } from '../../mcp/schemas'
import { parseTargetKey } from '../../parseTargetKey'
import { getParameters } from '../getParameters'

export const oscGetParameterTool = defineTool({
  name: 'osc_get_parameter',
  description:
    'Read what the console has now for one or more parameters, by OSC address or by target and name, each with its description and unit. Switches read as true or false.',
  input: z.object({
    deviceId: deviceIdArg,
    address: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .describe(
        'One OSC address ("/ch/01/mix/fader") or several, read in one call',
      ),
    params: z
      .array(
        z.object({
          target: targetKeyInput,
          param: z.string().describe('level, on, eq/2/g, dyn/thr…'),
        }),
      )
      .optional()
      .describe('Parameters by target and name, the same on every console'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, address, params }) => {
    checkDeviceId(deviceId)
    const addresses = address === undefined ? [] : [address].flat()
    const refs = [
      ...addresses.map((a) => ({ address: a })),
      ...(params ?? []).map(({ target, param }) => ({
        target: parseTargetKey(target),
        param,
      })),
    ]
    if (refs.length === 0) {
      throw new MixingInputError('Give an `address` or `params` to read')
    }
    return getParameters(refs)
  },
})
