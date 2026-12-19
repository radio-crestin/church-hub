import { z } from 'zod'

import { mixArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { releaseMonitor } from '../../monitor/routing/releaseMonitor'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const monitorRoutingReleaseTool = defineTool({
  name: 'monitor_routing_release',
  description:
    'Take a monitored mix off USB: every value monitor_routing_apply overwrote goes back, last first, as one change-log group (undo routes it again). A value a Host FX slot or another monitor still needs stays and is handed to it (`handedOver`). `complete` false: the console or the safety rules refused some; the rest is kept to release again. Nothing monitored for the mix: `released` false.',
  input: z.object({ deviceId: deviceIdArg, mix: mixArg }),
  permission: 'mixing.control',
  run: ({ deviceId, mix }, caller) => {
    checkDeviceId(deviceId)
    return releaseMonitor(mix, caller)
  },
})
