import { z } from 'zod'

import { hostFxStatus } from '../../hostfx/slots/hostFxStatus'
import { defineTool } from '../../mcp/defineTool'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const hostFxRoutingStatusTool = defineTool({
  name: 'host_fx_routing_status',
  description:
    'The Host FX slots saved for the console, and whether the console still has each one\'s routing: state "ok", "lost" (a scene load, ' +
    'a reboot, or someone moved it: problems says what, as message keys with params ({ key, params }); offer to plan and apply it again with host_fx_routing_apply) or ' +
    '"unknown" (not connected). Also where each comes back (returnsOn, e.g. FX return 2, USB 13-14), a ping\'s loop left in place ' +
    '(pingLeft), and the USB channels the slots use.',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return hostFxStatus()
  },
})
