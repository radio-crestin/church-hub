import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { outputShape } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'

export const broadcastOutputTool = defineTool({
  name: 'broadcast_output',
  description:
    'Where the broadcast mix goes, and how it is going. With no fields: the leg on air (the mix or the backup), its ' +
    'feeds, failovers, latency and OBS\'s inputs. target: "obs" (Church Hub makes two Media Sources in every OBS scene, ' +
    "the mix and a muted backup, reading this computer's SRT feeds; OBS switches to the backup if the mix feed drops), " +
    '"relay" (Church Hub\'s own stream takes the mix as its sound), or "none". port: the mix feed\'s UDP port on ' +
    "127.0.0.1 (the backup's is the next; 0: one is picked). backup: one or two USB inputs the backup leg is made of. " +
    'Changing it needs the mixing.setup permission; on air, only a person changes it.',
  input: z.object({
    target: outputShape.shape.target.optional(),
    port: outputShape.shape.port.optional(),
    bitrateKbps: outputShape.shape.bitrateKbps.optional(),
    backup: outputShape.shape.backup.optional(),
  }),
  permission: 'mixing.view',
  run: async (input, caller) => {
    const given = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined),
    )
    if (Object.keys(given).length === 0) {
      return {
        output: readBroadcast().config.output,
        status: (await broadcastStatus()).output,
      }
    }
    requirePermission(caller, 'mixing.setup', 'Changing the broadcast output')
    const output = { ...readBroadcast().config.output, ...given }
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, null),
      changes: [
        {
          target: broadcastTarget(),
          param: 'output',
          value: JSON.stringify(output),
        },
      ],
    })
    return {
      ...writeResult(result),
      output: readBroadcast().config.output,
      status: (await broadcastStatus()).output,
    }
  },
})
