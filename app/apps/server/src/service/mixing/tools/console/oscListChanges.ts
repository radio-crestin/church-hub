import { z } from 'zod'

import { listChanges } from '../../changes/log/listChanges'
import { defineTool } from '../../mcp/defineTool'

export const oscListChangesTool = defineTool({
  name: 'osc_list_changes',
  description:
    'Every change to the console, newest first, whoever made it: an agent (source "ai", with its name in `agent`), a person in Church Hub ("operator"), the default mix and its scene or song overrides ("automation"), an undo ("undo"), and anyone on the desk itself or in another app such as X32-Edit ("console"). Each has its time, the parameter, before → after, the reason, and whether it was applied or skipped (and why: locked, protected, step_too_large, rate_limited); `groupId` ties a change set together, `undoneBy` says it was undone. Page back with `before` (the `nextBefore` of the last page).',
  input: z.object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(5000)
      .default(300)
      .describe('At most this many changes'),
    before: z
      .number()
      .int()
      .optional()
      .describe(
        "Only changes older than this id: the previous page's `nextBefore`",
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ limit, before }) => listChanges({ limit, before }),
})
