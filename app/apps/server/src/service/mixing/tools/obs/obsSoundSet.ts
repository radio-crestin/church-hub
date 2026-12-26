import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { applyObsSound } from '../../obs/sound/applyObsSound'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'
import { broadcastWriter } from '../broadcast/broadcastWriter'

export const obsSoundSetTool = defineTool({
  name: 'obs_sound_set',
  description:
    'Switches whose sound OBS plays. `church-hub`: the broadcast mix starts, goes to OBS, and once OBS reads it the ' +
    "mixer's own inputs, microphones and cameras' sound in OBS are muted and AI Mixing's source is hidden. `mixer`: " +
    'the input straight from the mixer that OBS has, or one made for it, then the mix leaves OBS and stops. ' +
    "`ai-mixing`: its source is shown again where it was. Never both and never none: one that can't start leaves OBS " +
    'as it was. Waits up to 15 seconds for OBS. While OBS streams or records nothing is switched: the choice waits ' +
    '(`waiting`) until about a minute after that ends; choosing what OBS plays now forgets it. obs_sound_put_back undoes all.',
  input: z.object({ source: z.enum(['church-hub', 'mixer', 'ai-mixing']) }),
  permission: 'mixing.setup',
  run: async ({ source }, caller) => {
    await applyObsSound(source, broadcastWriter(caller, 'OBS sound'))
    return obsSoundStatus()
  },
})
