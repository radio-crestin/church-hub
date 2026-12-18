import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listScenes } from '../../scenes/listScenes'

export const oscBackupListTool = defineTool({
  name: 'osc_backup_list',
  description:
    'The console backups, newest first (or the snapshots, or both), without their contents: id, name, how and when each was made, its console and how many settings it holds.',
  input: z.object({
    kind: z
      .enum(['backup', 'snapshot', 'all'])
      .default('backup')
      .describe('Backups, snapshots, or both'),
    consoleId: z
      .string()
      .optional()
      .describe("Only one saved console's (osc_list_devices)"),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ kind, consoleId }) =>
    listScenes({ kind: kind === 'all' ? undefined : kind, consoleId }),
})
