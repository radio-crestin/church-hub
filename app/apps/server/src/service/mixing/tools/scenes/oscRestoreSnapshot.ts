import { restoreForCaller } from './restoreForCaller'
import { restoreInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'

export const oscRestoreSnapshotTool = defineTool({
  name: 'osc_restore_snapshot',
  description:
    'Put the console back as a snapshot holds it: all of it, or only some strips and sections. What differs from now is written as one change set (`groupId`) that osc_undo_change takes back at once, through the same safety rules as any change; `dryRun` only says what it would write. Only the sound is written: routing, +48V and the console settings are listed in `held` and left as they are unless `withSetup`. `partial` with `failed` or `unread` says what was not written.',
  input: restoreInput,
  permission: 'mixing.control',
  run: restoreForCaller,
})
