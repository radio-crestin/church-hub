import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { obsSoundStatus } from '../../obs/sound/obsSoundStatus'

export const obsSoundTool = defineTool({
  name: 'obs_sound',
  description:
    "Whose sound OBS plays: AI Mixing's own source (`ai-mixing`) or Church Hub's broadcast mix (`church-hub`), the " +
    "`choices` there are on this computer, whether a service is live (nothing is switched then), and when AI Mixing's " +
    'virtual mixer was brought over into the broadcast mix (`broughtOver`: `left` is what of it did not come). ' +
    'obs_sound_set switches.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => obsSoundStatus(),
})
