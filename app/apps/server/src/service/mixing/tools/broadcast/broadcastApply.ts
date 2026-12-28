import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { broadcastConfigSchema } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastApplyTool = defineTool({
  name: 'broadcast_apply',
  description:
    "Sets the broadcast mix's whole setup (as broadcast_get returns its `config`). The running mix takes it between two " +
    "blocks: values at once, smoothed; a new chain built aside and swapped in. Checked first: a setup the mix can't run " +
    "is refused and nothing changes. The output's port stays this computer's when left 0. Logged as one change on the " +
    'virtual mixer (broadcast_versions, osc_undo_change). On air, only a person applies a whole setup.',
  input: z.object({
    mixer: mixerArg,
    config: broadcastConfigSchema,
    label: z
      .string()
      .min(1)
      .describe('What this setup is for, as Changes shows it'),
  }),
  permission: 'mixing.control',
  run: ({ mixer, config, label }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { output } = readBroadcast(mixerId).config
      const port = config.output.port || output.port
      const value = JSON.stringify({
        ...config,
        output: { ...config.output, port },
      })
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, label),
        changes: [{ target: broadcastTarget(mixerId), param: 'config', value }],
      })
      return { ...writeResult(result), config: readBroadcast(mixerId).config }
    }),
})
