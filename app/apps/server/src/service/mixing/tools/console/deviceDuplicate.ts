import { z } from 'zod'

import { findSavedConsole } from '../../consoles/findSavedConsole'
import { defineTool } from '../../mcp/defineTool'
import { duplicateConsole } from '../duplicateConsole'

export const deviceDuplicateTool = defineTool({
  name: 'device_duplicate',
  description:
    'Save a copy of a console under a new name, at the same address (to change the copy: device_update).',
  input: z.object({
    deviceId: z.string().describe('The console to copy (device_list)'),
    name: z.string().optional().describe('Defaults to "<name> (copy)"'),
  }),
  permission: 'mixing.setup',
  run: ({ deviceId, name }) =>
    duplicateConsole(
      deviceId,
      name ?? `${findSavedConsole(deviceId).name} (copy)`,
    ),
})
