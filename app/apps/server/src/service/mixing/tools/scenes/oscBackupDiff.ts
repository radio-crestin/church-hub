import { z } from 'zod'

import { groupDiff } from '../../changes/log/groupDiff'
import { defineTool } from '../../mcp/defineTool'
import { diffScene } from '../../scenes/diffScene'

const sideArg = z
  .union([z.number().int().positive(), z.literal('current')])
  .describe('A backup or snapshot id, or "current": what the console holds now')

export const oscBackupDiffTool = defineTool({
  name: 'osc_backup_diff',
  description:
    'What differs between two mixer states, before → after, grouped per strip and section: a backup or snapshot against what the console holds now, or two of them. Setup a restore leaves alone (routing, +48V, console settings) is marked `setup`.',
  input: z.object({
    from: sideArg,
    to: sideArg.default('current'),
  }),
  permission: 'mixing.control',
  readOnly: true,
  run: async ({ from, to }) => {
    if (from === 'current' && to === 'current') return []
    // diffScene reads from a stored scene; "current" first is the same diff turned around.
    const entries =
      from === 'current'
        ? (await diffScene(to as number, 'now')).map((entry) => ({
            ...entry,
            before: entry.after,
            after: entry.before,
          }))
        : await diffScene(from, to === 'current' ? 'now' : to)
    return groupDiff(entries)
  },
})
