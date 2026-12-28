import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { getPlayback } from '../../recordings/playback/currentPlayback'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const playbackStatusTool = defineTool({
  name: 'playback_status',
  description:
    'What plays through the console now (status playing or paused; ended while it is being stopped at its end): position, tracks with their channels, mute/solo, loop, and the routing it changed. null when nothing plays.',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    const state = getPlayback()
    return { playback: state && state.status !== 'stopped' ? state : null }
  },
})
