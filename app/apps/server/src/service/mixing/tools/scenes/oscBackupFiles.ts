import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listSceneFiles } from '../../scenes/sceneFiles'

export const oscBackupFilesTool = defineTool({
  name: 'osc_backup_files',
  description:
    'The .scn scene files on this computer (Documents/Church Hub/Mixing, Downloads, the Desktop, Documents, the home folder), newest first, each by its `id` and folder, to add one with osc_backup_import or osc_import_snapshot.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listSceneFiles(),
})
