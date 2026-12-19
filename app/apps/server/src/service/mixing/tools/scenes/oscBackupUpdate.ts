import { z } from 'zod'

import { sceneIdArg } from './schemas'
import { MixingNotFoundError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { renameScene } from '../../scenes/upsertScene'

export const oscBackupUpdateTool = defineTool({
  name: 'osc_backup_update',
  description: 'Rename a backup or a snapshot.',
  input: z.object({
    id: sceneIdArg,
    name: z.string().min(1).max(120).describe('Its new name'),
  }),
  permission: 'mixing.control',
  run: ({ id, name }) => {
    const scene = renameScene(id, name)
    if (!scene) throw new MixingNotFoundError('No such snapshot or backup')
    return scene
  },
})
