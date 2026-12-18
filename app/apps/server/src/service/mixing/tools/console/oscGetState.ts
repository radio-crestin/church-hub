import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { MixingInputError } from '../../console/mixingErrors'
import { mixParamOfAddress } from '../../console/mixParamOfAddress'
import { defineTool } from '../../mcp/defineTool'
import { targetKeyInput } from '../../mcp/schemas'
import { parseTargetKey } from '../../parseTargetKey'
import type { MixTarget } from '../../types'
import { getMixerState } from '../getMixerState'

/** The strip a section names (`ch/01`, `bus/1`, `main/st`, `lr`, `fx/1`, `headamp/000`). */
function sectionTarget(section: string): MixTarget {
  const path = section.replace(/^\/+|\/+$/g, '')
  const { target } = mixParamOfAddress(`/${path}/on`)
  if (target.kind === 'console') {
    throw new MixingInputError(
      '`section` is one strip as the console names it: ch/01, bus/1, main/st, lr, dca/1, fx/1',
    )
  }
  return target
}

export const oscGetStateTool = defineTool({
  name: 'osc_get_state',
  description:
    'The whole desk as the console has it now: every strip (channels, aux ins and FX returns, buses, FX sends, matrices, DCAs and the main), each with its name, colour, mute (`on` false is muted), fader (dB, -90 is off), pan and DCAs. Give one strip (`section` or `target`) to get all of its parameters too (EQ, dynamics, gate, insert, sends, preamp), each with its type, unit and value. Call this right after connecting to learn the desk.',
  input: z.object({
    deviceId: deviceIdArg,
    section: z
      .string()
      .optional()
      .describe(
        'One strip as the console names it, for its parameters: "ch/01" (channel 1), "bus/1", "main/st" (X32) or "lr" (X Air), "fx/1"',
      ),
    target: targetKeyInput.optional(),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, section, target }) => {
    checkDeviceId(deviceId)
    return getMixerState(
      target !== undefined
        ? parseTargetKey(target)
        : section === undefined
          ? undefined
          : sectionTarget(section),
    )
  },
})
