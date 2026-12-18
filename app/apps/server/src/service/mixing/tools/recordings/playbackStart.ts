import { z } from 'zod'

import { loopArg, recordingIdArg, trackSettingsArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { playRecording } from '../../recordings/playback/playRecording'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const playbackStartTool = defineTool({
  name: 'playback_start',
  description:
    "Play a recording through the console: each track goes out the USB interface into a channel's USB return, as if the sources were live (virtual soundcheck). The channels are switched to USB first (through the change log) and put back on stop. Each track plays into the channel that took what it recorded, unless mapped otherwise; notes say when that channel is a guess; solo/mute per track; loop a region (it starts at the loop unless startMs is given). At the end it stays paused at the end (status ended) with the channels still on USB, until playback_stop; playing on starts over.",
  input: z.object({
    recordingId: recordingIdArg,
    deviceId: deviceIdArg,
    tracks: trackSettingsArg,
    only: z
      .array(z.number().int().min(1))
      .optional()
      .describe(
        "Play only these tracks (the others' channels stay on their inputs)",
      ),
    startMs: z.number().min(0).optional(),
    loop: loopArg,
    audioDevice: z
      .string()
      .optional()
      .describe(
        "The computer's sound card to play through (default: the console's USB interface)",
      ),
  }),
  permission: 'mixing.control',
  run: ({ recordingId, deviceId, ...options }, caller) => {
    checkDeviceId(deviceId)
    return playRecording(recordingId, options, caller)
  },
})
