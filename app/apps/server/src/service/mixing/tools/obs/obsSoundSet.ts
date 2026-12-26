import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { applyObsSound } from '../../obs/sound/applyObsSound'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'
import { upsertObsSound } from '../../obs/sound/store/upsertObsSound'
import { broadcastWriter } from '../broadcast/broadcastWriter'

export const obsSoundSetTool = defineTool({
  name: 'obs_sound_set',
  description:
    'Switches whose sound OBS plays. `church-hub`: the broadcast mix starts, goes to OBS, and once OBS reads it the ' +
    "mixer's own inputs, microphones and cameras' sound in OBS are muted and another virtual mixer's source is hidden. " +
    '`mixer`: the input straight from the mixer that OBS has, or one made for it, then the mix leaves OBS and stops. ' +
    "Never both and never none: one that can't start leaves OBS as it was, and a mix with no channels is refused. " +
    'Waits up to 15 seconds for OBS. While OBS streams or records nothing is switched: the choice waits ' +
    '(`waiting`) until about a minute after that ends; `null` forgets it and leaves OBS as it is. obs_sound_put_back undoes all.',
  input: z.object({ source: z.enum(['church-hub', 'mixer']).nullable() }),
  permission: 'mixing.setup',
  run: async ({ source }, caller) => {
    if (source) {
      await applyObsSound(source, broadcastWriter(caller, 'OBS sound'))
    } else {
      upsertObsSound({ waiting: null, failed: null })
    }
    return obsSoundStatus()
  },
})
