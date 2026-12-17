import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listConsoles } from '../listConsoles'

export const oscListDevicesTool = defineTool({
  name: 'osc_list_devices',
  description:
    "List the consoles this computer knows (X32 or M32, X Air, or Church Hub's practice mixer), each with its id, kind, address and name; `active` marks the chosen one (Church Hub works with one console at a time), and `status` says whether it is connected (connected, connecting, reconnecting or disconnected).",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listConsoles(),
})
