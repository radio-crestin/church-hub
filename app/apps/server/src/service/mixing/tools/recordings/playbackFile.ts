import { resolve } from 'node:path'
import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { playFile } from '../../recordings/playback/playFile'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const playbackFileTool = defineTool({
  name: 'playback_file',
  description:
    'Play one audio file (WAV, MP3, AIFF, FLAC… mixed to mono) into one console channel through its USB return, e.g. a test signal or a reference track. The channel goes back to its input on stop.',
  input: z.object({
    file: z
      .string()
      .describe('Path of the audio file on the computer running Church Hub'),
    channel: z.number().int().min(1),
    deviceId: deviceIdArg,
    loop: z.boolean().default(false),
    audioDevice: z.string().optional(),
  }),
  permission: 'mixing.control',
  run: ({ file, channel, deviceId, loop, audioDevice }, caller) => {
    checkDeviceId(deviceId)
    return playFile(resolve(file), [channel], { loop, audioDevice }, caller)
  },
})
