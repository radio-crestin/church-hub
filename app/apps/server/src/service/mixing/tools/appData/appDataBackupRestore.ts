import { z } from 'zod'

import { backupResult } from './backupResult'
import { restoreBackup, restoreLocalBackup } from '../../../backup'
import { defineTool } from '../../mcp/defineTool'
import { requireAdmin } from '../../mcp/requireAdmin'

export const appDataBackupRestoreTool = defineTool({
  name: 'app_data_backup_restore',
  description:
    "Replace all of Church Hub's data with a backup's: one in the backup folder (`fileName` from data_backup_list) or on Google Drive (`driveFileId`). Church Hub restarts afterwards. Only an administrator in the app, and only when they asked for it.",
  input: z.object({
    fileName: z
      .string()
      .optional()
      .describe('A backup in the backup folder, by its file name'),
    driveFileId: z
      .string()
      .optional()
      .describe(
        'A backup on Google Drive, by its id (data_backup_list from drive)',
      ),
  }),
  permission: 'mixing.control',
  run: async ({ fileName, driveFileId }, caller) => {
    requireAdmin(caller, "restore Church Hub's data")
    const result =
      driveFileId === undefined
        ? await restoreLocalBackup({ fileName })
        : await restoreBackup(driveFileId)
    const { message, requiresRestart } = backupResult(result)
    return { message, requiresRestart }
  },
})
