import { exportSceneInput } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { exportSceneFile } from '../../scenes/sceneFiles'

export const oscExportSnapshotTool = defineTool({
  name: 'osc_export_snapshot',
  description:
    'Save a snapshot as a .scn file that X32-Edit, X-Air Edit and another Church Hub open, in Documents/Church Hub/Mixing, never over another file. Returns the file (its id and folder).',
  input: exportSceneInput,
  permission: 'mixing.control',
  run: ({ id, fileName }) => exportSceneFile(id, fileName),
})
