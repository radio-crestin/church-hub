import { z } from 'zod'

import { changeFilterInput, toChangeFilter } from './schemas'
import { listChangeGroups } from '../../changes/log/listChangeGroups'
import { defineTool } from '../../mcp/defineTool'

export const oscListSessionsTool = defineTool({
  name: 'osc_list_sessions',
  description:
    "The change log's change sets, newest first: each agent run, restore, drag or desk move, with who made it, its reason, how many changes it holds and when. An agent's session is its sets (`agent`). Church Hub keeps one change log: read a set with osc_read_session, list single changes with osc_list_changes; the console's backups are osc_backup_list.",
  input: changeFilterInput
    .pick({ agent: true, sources: true, since: true, until: true })
    .extend({
      limit: z
        .number()
        .int()
        .min(1)
        .max(500)
        .default(50)
        .describe('At most this many sets'),
    }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ limit, ...filter }) =>
    listChangeGroups(toChangeFilter(filter), limit),
})
