import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { broadcastConfigSchema } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastApplyTool = defineTool({
  name: 'broadcast_apply',
  description:
    "Sets the broadcast mix's whole setup (as broadcast_get returns its `config`). The running mix takes it between two " +
    "blocks: values at once, smoothed; a new chain built aside and swapped in. Checked first: a setup the mix can't run " +
    "is refused and nothing changes. The output's port stays this computer's when left 0. Logged as one change on the " +
    'virtual mixer (broadcast_versions, osc_undo_change). On air, only a person applies a whole setup.',
  input: z.object({
    config: broadcastConfigSchema,
    label: z
      .string()
      .min(1)
      .describe('What this setup is for, as Changes shows it'),
  }),
  permission: 'mixing.control',
  run: async ({ config, label }, caller) => {
    const { output } = readBroadcast().config
    const port = config.output.port || output.port
    const value = JSON.stringify({
      ...config,
      output: { ...config.output, port },
    })
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, label),
      changes: [{ target: broadcastTarget(), param: 'config', value }],
    })
    return { ...writeResult(result), config: readBroadcast().config }
  },
})
