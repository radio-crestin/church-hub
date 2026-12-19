import { z } from 'zod'

import { requestOf } from './requestOf'
import { confirmArg, slotArgs, slotIdArg } from './schemas'
import { applyHostFxSlot } from '../../hostfx/slots/applyHostFxSlot'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'

export const hostFxRoutingApplyTool = defineTool({
  name: 'host_fx_routing_apply',
  description:
    "Apply a Host FX slot's routing (as host_fx_routing_plan shows it; ask the person first), as one change set in the change log: " +
    'undoing that set (osc_undo_change groupId) puts the console back. What it overwrites is kept until host_fx_routing_remove ' +
    'puts it back, also across restarts; applying a saved slot again (after a scene load lost it) keeps those values. ' +
    'Refuses when it would break another slot, a slot whose return or insert channel is in use (plan.occupied) unless confirm, ' +
    'and one with no free USB send (needsChoice) until usbSend is given, or no free USB pair for an FX return (needsReturnChoice) ' +
    "until usbReturn is given. An agent's changes pass the safety rules: those held back are in skipped, and complete is false. " +
    'Returns the applied changes, the change set (groupId) and the engine mapping.',
  input: z.object({
    ...slotArgs,
    slotId: slotIdArg.optional(),
    confirm: confirmArg,
  }),
  permission: 'mixing.setup',
  run: (input, caller) => {
    checkDeviceId(input.deviceId)
    // A person in the app picks the channel themselves; an agent asks first.
    const confirmed = caller.kind === 'user' || input.confirm === true
    return applyHostFxSlot(requestOf(input), input.slotId, confirmed, caller)
  },
})
