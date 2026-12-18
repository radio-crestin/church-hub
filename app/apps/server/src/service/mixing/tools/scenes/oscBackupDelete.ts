import { z } from 'zod'

import { sceneIdArg } from './schemas'
import { MixingNotFoundError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { deleteScene } from '../../scenes/deleteScene'

export const oscBackupDeleteTool = defineTool({
  name: 'osc_backup_delete',
  description:
    'Delete a backup or a snapshot. The app offers its Undo for a while; only when the user asked to delete it.',
  input: z.object({ id: sceneIdArg }),
  permission: 'mixing.control',
  run: ({ id }) => {
    if (!deleteScene(id)) {
      throw new MixingNotFoundError('No such snapshot or backup')
    }
    return { deleted: id }
  },
})
