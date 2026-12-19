import { exportSceneInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { exportSceneFile } from '../../scenes/sceneFiles'

export const oscBackupExportTool = defineTool({
  name: 'osc_backup_export',
  description:
    'Save a backup as a .scn file that X32-Edit and X-Air Edit open, in Documents/Church Hub/Mixing, never over another file. Returns the file (its id and folder).',
  input: exportSceneInput,
  permission: 'mixing.control',
  run: ({ id, fileName }) => exportSceneFile(id, fileName),
})
