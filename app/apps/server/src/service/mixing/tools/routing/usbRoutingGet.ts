import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { getUsbRouting } from '../../routing/getUsbRouting'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const usbRoutingGetTool = defineTool({
  name: 'usb_routing_get',
  description:
    "The console's USB routing as it is now: which channels play from the computer (`channelsOnUsb`), and what each USB send carries to it (`usbSends`: on an X Air each USB channel with its source, tap point and channel name, on an X32 each card block of 8). Read it before recording, playing back or routing monitor mixes.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return getUsbRouting()
  },
})
