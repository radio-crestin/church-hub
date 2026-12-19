import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listConsoles } from '../listConsoles'

export const deviceListTool = defineTool({
  name: 'device_list',
  description:
    'List the saved consoles (Settings › Consoles): each has an id, a name, its kind (x32, xair or practice) and its address. One is chosen at a time (`active`), and every console tool works on it; `status` is its connection. Tools that take a deviceId take one of these ids.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listConsoles(),
})
