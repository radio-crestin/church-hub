import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'
import { mixerArg } from '../broadcast/mixerArg'

export const obsSoundTool = defineTool({
  name: 'obs_sound',
  description:
    "Whose sound OBS plays: a virtual mixer of Church Hub's (`church-hub`, `mixer`: which), or an input straight from the " +
    'mixer (`mixer`); null: neither. `playsOwn`: OBS plays another virtual mixer by itself, which Church Hub leaves as ' +
    'it is until a sound is chosen here. Also whether a service is live and which choice waits for its end ' +
    '(`waiting`, `waitingMixer`), why a virtual mixer has no sound for OBS (`problem`), the inputs with sound of their own in an OBS nobody ' +
    'let Church Hub set yet (`own`: it mutes them), the input with which OBS records what this computer plays ' +
    '(`computerSound`: a mixer OBS plays is not to be listened to there), and since when it sets it (`setSince`). obs_sound_set switches.',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.view',
  readOnly: true,
  // None named: also in a church that removed its virtual mixers, whose OBS takes the console's own sound.
  run: ({ mixer }) => obsSoundStatus(mixer && virtualMixerId(mixer)),
})
