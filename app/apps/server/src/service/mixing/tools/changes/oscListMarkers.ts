import { z } from 'zod'

import { changeFilterInput } from './schemas'
import { listLocators } from '../../locators/listLocators'
import { defineTool } from '../../mcp/defineTool'

export const oscListMarkersTool = defineTool({
  name: 'osc_list_markers',
  description:
    'The markers the person put in Changes during a service or a rehearsal, newest first: the moment (`at`, Unix ms), its `name`, and the `note` they wrote about it ("feedback on the lectern mic", "the choir was too quiet"). Read them before you look for what to fix: they say when something happened and what the person heard. A marker put while a recording ran has its `recordingId` and `recordingAtMs`: listen to and analyse the recording there. Relate one to osc_list_changes around the same moment.',
  input: changeFilterInput.pick({ since: true, until: true }).extend({
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .describe('At most this many markers'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ since = 0, until = Number.POSITIVE_INFINITY, limit }) =>
    listLocators()
      .filter(({ at }) => at >= since && at <= until)
      .reverse()
      .slice(0, limit),
})
