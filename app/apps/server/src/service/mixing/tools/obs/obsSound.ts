import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'

export const obsSoundTool = defineTool({
  name: 'obs_sound',
  description:
    "Whose sound OBS plays: Church Hub's broadcast mix (`church-hub`), an input straight from the mixer (`mixer`) or " +
    "AI Mixing's own source (`ai-mixing`); null: none of them. Also the `choices` there are on this computer, whether " +
    'a service is live and which choice waits for its end (`waiting`), why the mix has no sound for OBS (`problem`), ' +
    'the inputs with sound of their own in an OBS nobody let Church Hub set yet (`own`: it mutes them), since when it ' +
    "sets it (`setSince`), and when AI Mixing's virtual mixer was brought over into the broadcast mix (`broughtOver`: " +
    '`left` is what of it did not come). obs_sound_set switches.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => obsSoundStatus(),
})
