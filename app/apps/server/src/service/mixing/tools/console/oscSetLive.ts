import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import {
  deviceIdArg,
  mixerArg,
  mixParamValueSchema,
  reasonArg,
} from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setParameters } from '../setParameters'

export const oscSetLiveTool = defineTool({
  name: 'osc_set_live',
  description:
    "For a control moved by hand in a UI (a fader drag, a mute click): sets one parameter at once, without logging every step. The whole drag is logged as one undoable change (from the value before it to the last one) when `done` is true or 1.5 s after the last move. Agents use osc_set_parameter: an agent's writes here pass the same safety rules, so the later steps of a drag would be held back (one change set every 10 s).",
  input: z.object({
    deviceId: deviceIdArg,
    address: z
      .string()
      .describe(
        'OSC address, e.g. "/ch/01/mix/fader" (a strip\'s fader) or "/ch/01/mix/on"',
      ),
    value: mixParamValueSchema,
    done: z
      .boolean()
      .default(false)
      .describe(
        'The gesture ended (the fader was released, the button clicked)',
      ),
    gestureId: z
      .string()
      .optional()
      .describe(
        "One drag's id, the same on each of its moves; defaults to one per caller",
      ),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: (
    { deviceId, address, value, done, gestureId, reason, mixer },
    caller,
  ) => {
    checkDeviceId(deviceId)
    const id =
      gestureId ?? `live:${caller.kind}:${caller.agent ?? caller.userId}`
    return setParameters([{ address, value }], {
      ...writerOf(caller, reason ?? null, mixer),
      gesture: { id, end: done },
    })
  },
})
