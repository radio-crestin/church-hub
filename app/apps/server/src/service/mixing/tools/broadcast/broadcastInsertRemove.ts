import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { atArg, insertArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { insertOf } from '../../broadcast/config/insertOf'
import { nodeOf, partOf } from '../../broadcast/config/nodeOf'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastInsertRemoveTool = defineTool({
  name: 'broadcast_insert_remove',
  description:
    'Removes an insert from a chain of the broadcast mix; the running mix swaps the shorter chain in with no gap. Profiles ' +
    'that set it go on without it. On air, only a person changes a chain.',
  input: z.object({ mixer: mixerArg, at: atArg, insert: insertArg }),
  permission: 'mixing.control',
  run: ({ mixer, at, insert }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { config } = readBroadcast(mixerId)
      const node = nodeOf(config, at)
      const { index } = insertOf(config, node, insert)
      const next = partOf(config, node).inserts.filter((_, i) => i !== index)
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, `Removed ${insert}`),
        changes: [
          {
            target: broadcastTarget(mixerId, node),
            param: 'inserts',
            value: JSON.stringify(next),
          },
        ],
      })
      return {
        ...writeResult(result),
        removed: insert,
        chain: partOf(readBroadcast(mixerId).config, node).inserts,
      }
    }),
})
