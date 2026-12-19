import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { getActiveConsole } from '../getActiveConsole'

export const getActiveDeviceTool = defineTool({
  name: 'get_active_device',
  description:
    "The console this computer works with (the chosen one, as saved) and its connection's state. Every console tool uses it, so don't ask the user which mixer. Call it at the start of a session to confirm; `console` null means none is chosen yet (osc_connect_device).",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => getActiveConsole(),
})
