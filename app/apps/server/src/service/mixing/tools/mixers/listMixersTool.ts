import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listMixers } from '../../mixers/listMixers'

export const listMixersTool = defineTool({
  name: 'list_mixers',
  description:
    "The mixers Church Hub mixes on. Consoles (`kind: console`): the desks in the room, changed over OSC, each with its address; one is connected at a time, and it is where a console tool's change goes when no `mixer` is named. The virtual mixer (`kind: virtual`, id `virtual`): Church Hub's own processing of the console's USB channels for the broadcast (Host FX, the broadcast mix); only its insert slots return into the console and change what the room hears. Each with its configurations (id 0 is its default one, always there, which keeps itself; the others are saved), the one it is on (`activeConfigId`) and how many edits since (`editedSince`, 0: as saved).",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listMixers(),
})
