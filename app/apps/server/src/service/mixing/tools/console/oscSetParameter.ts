import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import {
  deviceIdArg,
  mixerArg,
  mixParamValueSchema,
  reasonArg,
} from './schemas'
import { WRITE_RULES } from './writeRules'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { mixValueInput } from '../../mcp/schemas'
import { toMixValues } from '../../mcp/toMixValues'
import { writerOf } from '../../mcp/writerOf'
import { setParameters } from '../setParameters'

const addressValue = z.object({
  address: z.string(),
  value: mixParamValueSchema,
})

export const oscSetParameterTool = defineTool({
  name: 'osc_set_parameter',
  description: `Set one or more parameters as one change set: by OSC address (address and value, or the \`params\` array), or typed by target and name (\`changes\`, the same on every console). Switches take true or false. ${WRITE_RULES}`,
  input: z.object({
    deviceId: deviceIdArg,
    address: z
      .string()
      .optional()
      .describe('OSC address for one value, e.g. "/ch/01/mix/fader"'),
    value: mixParamValueSchema.optional(),
    params: z
      .array(addressValue)
      .optional()
      .describe('Several { address, value } pairs, set together'),
    changes: z
      .array(mixValueInput)
      .optional()
      .describe('Several { target, param, value }, set together'),
    reason: reasonArg,
    mixer: mixerArg,
    confirm: z
      .boolean()
      .optional()
      .describe(
        "Only after the person said the console's solo loop may change: writes what the loop guard refused (a loop channel on the main or a send, its input re-patched, the USB send carrying it moved), and a solo while someone is on the headphones or a service is live",
      ),
  }),
  permission: 'mixing.control',
  run: (
    { deviceId, address, value, params, changes, reason, mixer, confirm },
    caller,
  ) => {
    checkDeviceId(deviceId)
    if ((address === undefined) !== (value === undefined)) {
      throw new MixingInputError('`address` and `value` go together')
    }
    const one =
      address === undefined || value === undefined ? [] : [{ address, value }]
    return setParameters(
      [...one, ...(params ?? []), ...toMixValues(changes ?? [])],
      {
        ...writerOf(caller, reason ?? null, mixer),
        ...(confirm === true && { confirmSoloLoop: true }),
      },
    )
  },
})
