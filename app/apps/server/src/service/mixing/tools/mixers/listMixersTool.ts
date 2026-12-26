import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listMixers } from '../../mixers/listMixers'

export const listMixersTool = defineTool({
  name: 'list_mixers',
  description:
<<<<<<< HEAD
    "The mixers Church Hub mixes on. Consoles (`kind: console`): the desks in the room, changed over OSC, each with its address; one is connected at a time, and it is where a console tool's change goes when no `mixer` is named. Virtual mixers (`kind: virtual`; the ready-made one has id `virtual`, mixer_create makes others): Church Hub's own mixing on this computer, of its sound inputs and the console's USB channels, for OBS, the stream or headphones. `virtual` says which one plays (`playing`; one at a time), whether it is on (`enabled`) and how many channels it has; the broadcast_* tools set it up (`mixer`: its id). Host FX, logged on the ready-made one, is the only part that returns into the console and changes what the room hears. Each with its saved configurations, the one it is on (`activeConfigId`) and how many edits since (`editedSince`, 0: as saved).",
=======
    "The mixers Church Hub mixes on. Consoles (`kind: console`): the desks in the room, changed over OSC, each with its address; one is connected at a time, and it is where a console tool's change goes when no `mixer` is named. The virtual mixer (`kind: virtual`, id `virtual`): Church Hub's own processing of the console's USB channels for the broadcast (Host FX, the broadcast mix); only its insert slots return into the console and change what the room hears. Each with its configurations (id 0 is its default one, always there, which keeps itself; the others are saved), the one it is on (`activeConfigId`) and how many edits since (`editedSince`, 0: as saved).",
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listMixers(),
})
