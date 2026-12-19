import { restoreForCaller } from './restoreForCaller'
import { restoreInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'

export const oscBackupRestoreTool = defineTool({
  name: 'osc_backup_restore',
  description:
    'Restore a console backup: all of it, or only some strips and sections. Written as one change set osc_undo_change takes back at once, through the safety rules; `dryRun` only says what would change. Routing, +48V and the console settings are listed in `held` and left as they are unless `withSetup`.',
  input: restoreInput,
  permission: 'mixing.control',
  run: restoreForCaller,
})
