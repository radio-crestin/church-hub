import { z } from 'zod'

import { backupSettings } from './backupSettings'
import { getBackupConfig, upsertBackupConfig } from '../../../backup'
import { defineTool } from '../../mcp/defineTool'
import { requireAdmin } from '../../mcp/requireAdmin'

export const appDataBackupSettingsTool = defineTool({
  name: 'app_data_backup_settings',
  description:
    'Change how Church Hub backs its data up: automatic backups on or off, every how many hours, how many to keep. The backup folder is chosen in Settings › Backup. Only an administrator in the app.',
  input: z.object({
    automatic: z.boolean().optional().describe('Back up by itself'),
    everyHours: z
      .number()
      .int()
      .min(1)
      .max(24 * 30)
      .optional()
      .describe('How often, in hours'),
    keep: z
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe('How many backups to keep'),
  }),
  permission: 'mixing.control',
  run: async ({ automatic, everyHours, keep }, caller) => {
    requireAdmin(caller, 'change the backup settings')
    if (
      automatic === undefined &&
      everyHours === undefined &&
      keep === undefined
    ) {
      return backupSettings(await getBackupConfig())
    }
    return backupSettings(
      await upsertBackupConfig({
        ...(automatic !== undefined && { autoBackupEnabled: automatic }),
        ...(everyHours !== undefined && { intervalHours: everyHours }),
        ...(keep !== undefined && { maxBackups: keep }),
      }),
    )
  },
})
