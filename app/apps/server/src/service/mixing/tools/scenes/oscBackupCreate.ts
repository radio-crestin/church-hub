import { z } from 'zod'

import { sceneNameArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { createConsoleBackup } from '../createConsoleBackup'

export const oscBackupCreateTool = defineTool({
  name: 'osc_backup_create',
  description:
    'A full backup of the connected console now, kept under its saved console in Settings › Mixing › Devices (one is also made on each connect when the console changed). Returns it with its `id`.',
  input: z.object({ name: sceneNameArg }),
  permission: 'mixing.control',
  run: ({ name }) => createConsoleBackup({ name }),
})
