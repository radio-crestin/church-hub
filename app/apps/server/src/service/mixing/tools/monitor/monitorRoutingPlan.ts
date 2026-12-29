import { z } from 'zod'

import { mixArg, usbSendArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { planMonitor } from '../../monitor/routing/planMonitor'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const monitorRoutingPlanTool = defineTool({
  name: 'monitor_routing_plan',
  description:
    "Plan putting a mix (Main L/R or a bus) on the console's USB sends, so this computer hears it and streams it to phones (Mixer › Listen); nothing changes. Returns the USB channels it would use, each change with what it was, notes, warnings (a recording losing a track, an output that plays it too), conflicts with Host FX slots, other monitors or the solo loop, and, on an X Air with no free send, `needsChoice`: ask which send it may take, then plan again with usbSend. A mix already on USB needs no change. Show the plan to the person before monitor_routing_apply.",
  input: z.object({
    deviceId: deviceIdArg,
    mix: mixArg,
    usbSend: usbSendArg,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ deviceId, mix, usbSend }) => {
    checkDeviceId(deviceId)
    const { consoleId: _, ...plan } = await planMonitor(mix, usbSend)
    return plan
  },
})
