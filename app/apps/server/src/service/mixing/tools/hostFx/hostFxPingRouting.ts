import { z } from 'zod'

import { slotIdArg } from './schemas'
import { inRoutingTurn } from '../../hostfx/locks/inRoutingTurn'
import { inSlotTurn } from '../../hostfx/locks/inSlotTurn'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { pingHostFxSlot } from '../../hostfx/slots/pingHostFxSlot'
import { planHostFxPing } from '../../hostfx/slots/planHostFxPing'
import { savedSlot } from '../../hostfx/slots/savedSlot'
import { undoPing } from '../../hostfx/slots/undoPing'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const hostFxPingRoutingTool = defineTool({
  name: 'host_fx_ping_routing',
  description:
    "Measure a slot's round-trip latency through the console: its USB return comes straight back on a USB send (X Air: its USB send " +
    "taps the return channel; X32: its card block carries the card's own inputs), with the return channel muted so nobody hears it. " +
    '"plan" shows the loop; "run" sets it as one change set, has the audio engine ping through it and always puts the console back ' +
    '(latency.ms; ping says where the engine sends, engineWrites, and hears, engineReads); "restore" puts back a loop a ' +
    'run cut short left on the console.',
  input: z.object({
    deviceId: deviceIdArg,
    slotId: slotIdArg,
    action: z.enum(['plan', 'run', 'restore']).default('run'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId, slotId, action }, caller) => {
    checkDeviceId(deviceId)
    const consoleId = activeConsoleId()
    if (action === 'run') return pingHostFxSlot(consoleId, slotId, caller)
    if (action === 'plan')
      return {
        slotId,
        ...(await planHostFxPing(savedSlot(consoleId, slotId))),
      }
    const restored = await inRoutingTurn(consoleId, () =>
      inSlotTurn(consoleId, slotId, () =>
        undoPing(savedSlot(consoleId, slotId), caller),
      ),
    )
    return { slotId, restored }
  },
})
