import { z } from 'zod'

import { backupResult } from './backupResult'
import { importAppDataFile } from '../../../backup'
import { defineTool } from '../../mcp/defineTool'
import { requireAdmin } from '../../mcp/requireAdmin'

export const appDataBackupImportTool = defineTool({
  name: 'app_data_backup_import',
  description:
    'Add a Church Hub backup file found on this computer (app_data_backup_files, by `fileId`), from this computer or another, to the backup folder, so app_data_backup_restore can restore it. It replaces nothing. Only an administrator in the app.',
  input: z.object({
    fileId: z
      .string()
      .describe(
        'A file id from app_data_backup_files: `downloads/church-hub-backup-….db`',
      ),
  }),
  permission: 'mixing.control',
  run: async ({ fileId }, caller) => {
    requireAdmin(caller, "add a backup of Church Hub's data")
    return { fileName: backupResult(await importAppDataFile(fileId)).fileName }
  },
})
