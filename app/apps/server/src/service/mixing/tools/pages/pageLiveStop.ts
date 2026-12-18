import { z } from 'zod'

import { pageIdInput } from './pageInputs'
import { defineTool } from '../../mcp/defineTool'
import { pageSummary, stopPageLive } from '../../pages'

export const pageLiveStopTool = defineTool({
  name: 'page_live_stop',
  description:
    'Stop a live page: the app no longer pushes live sources to it. It stays listed, as it last was.',
  input: z.object({ id: pageIdInput }),
  permission: 'mixing.control',
  run: ({ id }) => pageSummary(stopPageLive(id)),
})
