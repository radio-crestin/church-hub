import { z } from 'zod'

import { backupResult } from './backupResult'
import {
  runLocalBackup,
  uploadBackup,
  upsertBackupConfig,
} from '../../../backup'
import { defineTool } from '../../mcp/defineTool'

export const dataBackupCreateTool = defineTool({
  name: 'data_backup_create',
  description:
    "Back up all of Church Hub's data now (songs, programs, settings, and the mixer's snapshots, backups and change log) through Church Hub's own backups: to the backup folder (Settings › Backup), or to Google Drive. Not the console's scene: that is osc_backup_create.",
  input: z.object({
    to: z
      .enum(['folder', 'drive'])
      .default('folder')
      .describe(
        "The backup folder on this computer, or the church's Google Drive",
      ),
  }),
  permission: 'mixing.control',
  run: async ({ to }) => {
    if (to === 'drive') {
      const { fileName, backup } = backupResult(await uploadBackup())
      await upsertBackupConfig({ lastBackupAt: Date.now() })
      return { fileName, backup }
    }
    const { fileName } = backupResult(await runLocalBackup())
    return { fileName }
  },
})
