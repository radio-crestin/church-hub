import { z } from 'zod'

import { mixArg, usbSendArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { applyMonitor } from '../../monitor/routing/applyMonitor'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const monitorRoutingApplyTool = defineTool({
  name: 'monitor_routing_apply',
  description:
    "Put a mix on USB for Monitor audio, as the plan said (monitor_routing_plan first): one change-log group, so undo puts the console back, and what it overwrote is kept for monitor_routing_release. Again on a mix already monitored: sets back only what the console lost (a scene load or a reboot). Refuses what would break a Host FX slot, another monitor or the solo loop (the USB send it is heard on), and an X Air with no free USB send until you name one (usbSend) after asking. Needs mixing.setup (routing is the console's setup).",
  input: z.object({
    deviceId: deviceIdArg,
    mix: mixArg,
    usbSend: usbSendArg,
  }),
  permission: 'mixing.control',
  run: ({ deviceId, mix, usbSend }, caller) => {
    checkDeviceId(deviceId)
    return applyMonitor(mix, usbSend, caller)
  },
})
