import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { atArg, insertArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { insertOf } from '../../broadcast/config/insertOf'
import { nodeOf, partOf } from '../../broadcast/config/nodeOf'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastInsertRemoveTool = defineTool({
  name: 'broadcast_insert_remove',
  description:
    'Removes an insert from a chain of the broadcast mix; the running mix swaps the shorter chain in with no gap. Profiles ' +
    'that set it go on without it. On air, only a person changes a chain.',
  input: z.object({ at: atArg, insert: insertArg }),
  permission: 'mixing.control',
  run: async ({ at, insert }, caller) => {
    const { config } = readBroadcast()
    const node = nodeOf(config, at)
    const { index } = insertOf(config, node, insert)
    const next = partOf(config, node).inserts.filter((_, i) => i !== index)
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, `Removed ${insert}`),
      changes: [
        {
          target: broadcastTarget(node),
          param: 'inserts',
          value: JSON.stringify(next),
        },
      ],
    })
    return {
      ...writeResult(result),
      removed: insert,
      chain: partOf(readBroadcast().config, node).inserts,
    }
  },
})
