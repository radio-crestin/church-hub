import { z } from 'zod'

import { slotIdArg } from './schemas'
import { removeHostFxSlot } from '../../hostfx/slots/removeHostFxSlot'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const hostFxRoutingRemoveTool = defineTool({
  name: 'host_fx_routing_remove',
  description:
    "Remove a Host FX slot's routing: puts back every value it changed (and a latency ping's loop left in place), as one change set " +
    'that can be undone too. Values another slot still needs stay, handed over to it. Keeps the slot, with what is still to put back, ' +
    'when the console or the safety rules refuse some (call again).',
  input: z.object({ deviceId: deviceIdArg, slotId: slotIdArg }),
  permission: 'mixing.setup',
  run: ({ deviceId, slotId }, caller) => {
    checkDeviceId(deviceId)
    return removeHostFxSlot(slotId, caller)
  },
})
