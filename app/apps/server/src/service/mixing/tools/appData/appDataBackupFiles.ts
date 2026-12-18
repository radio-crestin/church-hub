import { z } from 'zod'

import { withoutPath } from '../../../../utils/findUserFiles'
import { findAppDataFiles } from '../../../backup'
import { defineTool } from '../../mcp/defineTool'

export const appDataBackupFilesTool = defineTool({
  name: 'app_data_backup_files',
  description:
    'Church Hub backup files on this computer (the backup folder, Documents/Church Hub/Backups, Downloads, the Desktop), newest first, each by its `id` and folder, for app_data_backup_import.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: async () => (await findAppDataFiles()).map(withoutPath),
})
