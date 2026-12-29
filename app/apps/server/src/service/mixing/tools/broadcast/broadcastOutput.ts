import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { outputShape } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastOutputTool = defineTool({
  name: 'broadcast_output',
  description:
    'Where the broadcast mix goes, and how it is going. With no fields: the leg on air (the mix or the backup), its ' +
    'feed, failovers, latency and OBS\'s input. target: "obs" (Church Hub makes a Media Source in every OBS scene that ' +
    'reads the mix from this computer, always the same time behind, and mutes what else brings the room into OBS once ' +
    'OBS reads it; obs_sound_set is the same in one step, obs_sound_put_back undoes both), "relay" (Church Hub\'s own ' +
    'stream takes the mix as its sound), or "none". port: the feed\'s port on 127.0.0.1 (0: one is picked). backup: ' +
    "one or two USB inputs the backup leg is made of: it takes the mix's place, at the same time, when the mix is late. " +
    'Changing it needs the mixing.setup permission; on air, only a person changes it.',
  input: z.object({
    mixer: mixerArg,
    target: outputShape.shape.target.optional(),
    port: outputShape.shape.port.optional(),
    bitrateKbps: outputShape.shape.bitrateKbps.optional(),
    backup: outputShape.shape.backup.optional(),
  }),
  permission: 'mixing.view',
  run: (input, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(input.mixer)
      const given = Object.fromEntries(
        Object.entries(input).filter(([, v]) => v !== undefined),
      )
      if (Object.keys(given).length === 0) {
        return {
          output: readBroadcast(mixerId).config.output,
          status: (await broadcastStatus(mixerId)).output,
        }
      }
      requirePermission(caller, 'mixing.setup', 'Changing the broadcast output')
      const output = { ...readBroadcast(mixerId).config.output, ...given }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes: [
          {
            target: broadcastTarget(mixerId),
            param: 'output',
            value: JSON.stringify(output),
          },
        ],
      })
      return {
        ...writeResult(result),
        output: readBroadcast(mixerId).config.output,
        status: (await broadcastStatus(mixerId)).output,
      }
    }),
})
