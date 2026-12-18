import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { monitorStatus } from '../../monitor/routing/monitorStatus'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const monitorRoutingStatusTool = defineTool({
  name: 'monitor_routing_status',
  description:
    'The mixes put on USB for Monitor audio and whether the console still has each (`state` lost after a scene load or a reboot: monitor_routing_apply sets it again), every mix the console has with its name and the USB channels it is on now (`mixes`), and the solo loop as a mix (`solo`, with a problem when a loop channel reaches no USB send).',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return monitorStatus()
  },
})
