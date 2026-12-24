import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { applyObsSound } from '../../obs/sound/applyObsSound'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'
import { broadcastWriter } from '../broadcast/broadcastWriter'

export const obsSoundSetTool = defineTool({
  name: 'obs_sound_set',
  description:
    "Switches whose sound OBS plays. `church-hub`: the broadcast mix starts, goes to OBS, and once OBS reads it AI Mixing's " +
    'source is hidden in every scene. `ai-mixing`: its source is shown again where it was, then the broadcast mix ' +
    'leaves OBS and stops. Never both and never none: one that cannot start leaves OBS as it was. Waits up to 15 ' +
    'seconds for OBS. Refused while OBS streams or records, whichever way.',
  input: z.object({ source: z.enum(['ai-mixing', 'church-hub']) }),
  permission: 'mixing.setup',
  run: async ({ source }, caller) => {
    await applyObsSound(source, broadcastWriter(caller, 'OBS sound'))
    return obsSoundStatus()
  },
})
