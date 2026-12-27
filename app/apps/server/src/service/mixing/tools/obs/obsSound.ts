import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'

export const obsSoundTool = defineTool({
  name: 'obs_sound',
  description:
    "Whose sound OBS plays: Church Hub's virtual mixer, its broadcast mix (`church-hub`), or an input straight from the " +
    'mixer (`mixer`); null: neither. `playsOwn`: OBS plays another virtual mixer by itself, which Church Hub leaves as ' +
    'it is until a sound is chosen here. Also whether a service is live and which choice waits for its end ' +
    '(`waiting`), why the mix has no sound for OBS (`problem`), the inputs with sound of their own in an OBS nobody ' +
    'let Church Hub set yet (`own`: it mutes them), and since when it sets it (`setSince`). obs_sound_set switches.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => obsSoundStatus(),
})
