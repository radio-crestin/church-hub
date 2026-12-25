import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'
import { putObsBack } from '../../obs/sound/putObsBack'
import { broadcastWriter } from '../broadcast/broadcastWriter'

export const obsSoundPutBackTool = defineTool({
  name: 'obs_sound_put_back',
  description:
    'Puts OBS back as it was before Church Hub first set its sound (`setSince` in obs_sound): what it muted or hid is ' +
    'heard again, its own inputs are removed, and every audio sync offset and camera Render Delay is the one it had. ' +
    'Refused while OBS streams or records.',
  input: z.object({}),
  permission: 'mixing.setup',
  run: async (_input, caller) => {
    await putObsBack(broadcastWriter(caller, 'OBS sound'))
    return obsSoundStatus()
  },
})
