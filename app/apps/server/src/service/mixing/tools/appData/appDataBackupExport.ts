import { z } from 'zod'

import { backupResult } from './backupResult'
import { exportAppData } from '../../../backup'
import { defineTool } from '../../mcp/defineTool'

export const appDataBackupExportTool = defineTool({
  name: 'app_data_backup_export',
  description:
    "Save a copy of all of Church Hub's data, now, as one backup file in Documents/Church Hub/Backups, to keep somewhere else or move Church Hub to another computer. Returns the file (its id and folder).",
  input: z.object({}),
  permission: 'mixing.control',
  run: async () => backupResult(await exportAppData()).file,
})
