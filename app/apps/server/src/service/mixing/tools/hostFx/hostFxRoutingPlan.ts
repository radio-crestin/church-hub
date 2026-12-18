import { z } from 'zod'

import { requestOf } from './requestOf'
import { slotArgs, slotIdArg } from './schemas'
import { planHostFxSlot } from '../../hostfx/slots/planHostFxSlot'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'

export const hostFxRoutingPlanTool = defineTool({
  name: 'host_fx_routing_plan',
  description:
    "Plan the console routing for a Host FX slot (an effect this computer runs on the console's USB audio), without changing anything. " +
    'Send: a bus (or X Air FX send) goes out a USB send, the effect comes back on a USB return into a channel, the X Air aux ' +
    "return or an X Air FX return. Insert: a channel's raw input goes out its USB send and the channel plays the effect instead (X32: its whole block " +
    'of 8 moves to the card; the engine copies the others through). Returns changes (address, value, from, purpose: show them to ' +
    'the person and ask), engine (USB inputs, outputs and passthrough channels, 1-based), notes, warnings, conflicts and occupied ' +
    "(a return or insert channel that is named, the preacher's, or plays another USB return: say what it carries and ask before applying). " +
    'X Air: the return channel plays its own USB return number (the plan points its rtnsrc there and removing the slot puts it back); ' +
    'an FX return plays a free aligned pair (engine.outputs, e.g. [13, 14]) and stops playing FX N; needsChoice when no USB send is ' +
    'free (plan with usbSend), needsReturnChoice when no pair is (plan with usbReturn): ask the person which. ' +
    "Texts (purpose, notes, warnings, conflicts, occupied, why) are message keys with params ({ key, params }), which the app says in the person's language; " +
    'a param may itself be one, or a list of them.',
  input: z.object({ ...slotArgs, slotId: slotIdArg.optional() }),
  permission: 'mixing.view',
  readOnly: true,
  run: async (input) => {
    checkDeviceId(input.deviceId)
    const {
      requires: _,
      consoleId: __,
      ...plan
    } = await planHostFxSlot(requestOf(input), input.slotId)
    return plan
  },
})
