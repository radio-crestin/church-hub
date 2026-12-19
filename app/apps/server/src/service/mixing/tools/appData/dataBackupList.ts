import { z } from 'zod'

import { backupResult } from './backupResult'
import { backupSettings } from './backupSettings'
import { getBackupConfig, listBackups, listLocalBackups } from '../../../backup'
import { readDataNotice } from '../../../data-notice'
import { defineTool } from '../../mcp/defineTool'

export const dataBackupListTool = defineTool({
  name: 'data_backup_list',
  description:
    "The backups of Church Hub's data, newest first, with the backup settings: those in the backup folder on this computer (by file name, which app_data_backup_restore takes), or those on Google Drive. `notice`: what happened to the data at startup, until an administrator dismisses it (app_data_notice_dismiss): an older version opened data a newer one saved, kept as `keptIn` next to the database; null when nothing did.",
  input: z.object({
    from: z
      .enum(['folder', 'drive'])
      .default('folder')
      .describe('The backup folder on this computer, or Google Drive'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ from }) => {
    const settings = backupSettings(await getBackupConfig())
    const notice = readDataNotice()
    if (from === 'drive') {
      const { backups } = backupResult(await listBackups())
      return { settings, notice, backups: backups ?? [] }
    }
    const backups = (await listLocalBackups()).map(
      ({ path: _path, ...backup }) => backup,
    )
    return { settings, notice, backups }
  },
})
