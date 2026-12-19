import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { discardRestore } from '../../routing/discardRestore'
import { restoreFromRecording } from '../../routing/restoreFromRecording'
import { restorePending } from '../../routing/restorePending'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const usbRoutingRestoreTool = defineTool({
  name: 'usb_routing_restore',
  description:
    'Put the routing back: what a recording, playback or usb_routing_set "playback" changed (also after a crash), or with fromRecordingId the USB routing as it was before that recording changed it. ' +
    '`restored` lists each value written and whether the console took it; `complete` when all went back. ' +
    'Refused while the recording or playback that changed it runs: stopping it puts its routing back. ' +
    'discard: forget the saved routing and leave the console as it is (only when the user says so). ' +
    "Writing routing back needs mixing.setup (routing is the console's setup).",
  input: z.object({
    deviceId: deviceIdArg,
    fromRecordingId: z
      .string()
      .optional()
      .describe(
        'Recording id (recording_list): set the routing it changed back to how it was before it',
      ),
    discard: z.boolean().default(false),
  }),
  permission: 'mixing.control',
  run: async (
    { deviceId, fromRecordingId, discard },
    caller,
  ): Promise<object> => {
    checkDeviceId(deviceId)
    if (discard) return discardRestore()
    if (fromRecordingId) {
      return restoreFromRecording(fromRecordingId, writerOf(caller, null))
    }
    return restorePending(writerOf(caller, null))
  },
})
