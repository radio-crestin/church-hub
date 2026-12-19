import { importSceneInput } from './importSceneInput'
import { sceneFileInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'

export const oscImportSnapshotTool = defineTool({
  name: 'osc_import_snapshot',
  description:
    "Keep a .scn file (one osc_backup_files found, by `fileId`, or its `text`) as a snapshot. It is not written to the console: restore it with osc_restore_snapshot. Only its sound is kept, and a file that isn't a whole X32 or X Air scene is refused.",
  input: sceneFileInput,
  permission: 'mixing.control',
  run: (input) => importSceneInput(input, 'snapshot'),
})
