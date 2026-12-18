import { importSceneInput } from './importSceneInput'
import { sceneFileInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'

export const oscBackupImportTool = defineTool({
  name: 'osc_backup_import',
  description:
    "Add a .scn file (saved by Church Hub, X32-Edit or X-Air Edit; one osc_backup_files found, or its `text`) as a backup. It is not written to the console: restore it with osc_backup_restore. Only its sound is kept; a file that isn't a whole X32 or X Air scene is refused.",
  input: sceneFileInput,
  permission: 'mixing.control',
  run: (input) => importSceneInput(input, 'backup'),
})
