import { z } from 'zod'

import { recordSourceArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getUsbRouting } from '../../routing/getUsbRouting'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const usbRoutingGetTool = defineTool({
  name: 'usb_routing_get',
  description:
    'The console\'s USB routing as it is now: which channels play from the computer (`channelsOnUsb`), what each USB send carries to it (`usbSends`: on an X Air each USB channel read through its tap and the input patch, at AIN the socket ("In 14 → Ch 11 \'Pastor\'", "In 11 (no channel takes it)"), at a channel tap the channel strip ("Ch 11 \'Pastor\' (In 14), input"); on an X32 each card block of 8; on a WING each send\'s source and the channels that take it), and `pendingRestore`: routing Church Hub changed for a recording or a playback and has yet to put back. ' +
    'X32, WING and the practice mixer: `multitrackReady` when each input is on its own card channel or USB send, else `multitrackChanges`. ' +
    'X Air: `recording` says what a recording records from the sends as they are (tracks, each with its input, channels and name), which sends are kept (a mix such as Main L/R), the suggested changes with what each send carries before and after, a table per USB channel (now, after, track), notes, and the choice remembered for the console (`multitrackReady`: nothing left to decide). ' +
    "What the app shows the person (a change's `purpose`, a suggestion's `why` and `askAgain`, `kept[].why`, `missing.labels` and `.why`, `notes`) comes as `{key, params}`, said in their language by the app; `title`, now/after and before/after are plain text. " +
    'Read it before recording, playing back or routing monitor mixes.',
  input: z.object({ deviceId: deviceIdArg, source: recordSourceArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, source }) => {
    checkDeviceId(deviceId)
    return getUsbRouting(source)
  },
})
