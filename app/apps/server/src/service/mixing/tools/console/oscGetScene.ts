import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { sceneVersion } from '../../console/sceneVersions'
import { defineTool } from '../../mcp/defineTool'
import { getMixerState } from '../getMixerState'

export const oscGetSceneTool = defineTool({
  name: 'osc_get_scene',
  description:
    "Every strip as the console has it now (channels, returns, buses, FX sends, matrices, DCAs, the main): name, colour, mute, fader, pan and DCAs. Kept live from the console, so it answers at once. `version` is for osc_watch_scene's `since`. For one strip's other parameters, use osc_get_state with a section.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ deviceId }) => {
    checkDeviceId(deviceId)
    const version = sceneVersion()
    return { version, ...(await getMixerState()) }
  },
})
