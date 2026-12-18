import { z } from 'zod'

import { loopArg, trackSettingsArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { updatePlayback } from '../../recordings/playback/updatePlayback'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const playbackUpdateTool = defineTool({
  name: 'playback_update',
  description:
    'Change the playback while it runs: pause or play on, map a track to another channel, mute or solo tracks, seek, set or clear the loop (a new loop the position is outside of starts at its beginning). Paused, the channels stay on USB (silent) until it plays on or stops.',
  input: z.object({
    deviceId: deviceIdArg,
    paused: z
      .boolean()
      .optional()
      .describe('true pauses at the current position, false plays on from it'),
    tracks: trackSettingsArg,
    seekMs: z.number().min(0).optional(),
    loop: loopArg,
  }),
  permission: 'mixing.control',
  run: ({ deviceId, ...update }, caller) => {
    checkDeviceId(deviceId)
    return updatePlayback(update, caller)
  },
})
