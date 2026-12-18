import { z } from 'zod'

import { sceneIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { reasonArg } from '../console/schemas'
import { pushSnapshot } from '../pushSnapshot'

export const oscPushSnapshotTool = defineTool({
  name: 'osc_push_snapshot',
  description:
    'Write a whole snapshot or backup to the connected console (the one it came from, or another of its kind), as one change set osc_undo_change takes back. The sound only, like osc_restore_snapshot without a selection; to set single values by name, use osc_set_parameter.',
  input: z.object({ id: sceneIdArg, reason: reasonArg }),
  permission: 'mixing.control',
  run: ({ id, reason }, caller) =>
    pushSnapshot(id, writerOf(caller, reason ?? null)),
})
