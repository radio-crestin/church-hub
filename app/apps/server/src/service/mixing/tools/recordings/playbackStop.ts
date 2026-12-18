import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { stopPlayback } from '../../recordings/playback/stopPlayback'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const playbackStopTool = defineTool({
  name: 'playback_stop',
  description:
    'Stop playing through the console and put the channels back on their inputs.',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.control',
  run: ({ deviceId }, caller) => {
    checkDeviceId(deviceId)
    return stopPlayback(writerOf(caller, 'Playback stopped'))
  },
})
