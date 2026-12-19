import { z } from 'zod'

import { clearHighlight } from '../../map/clearHighlight'
import { defineTool } from '../../mcp/defineTool'

export const mapClearTool = defineTool({
  name: 'map_clear',
  description:
    'Map mode: takes your highlight off the screen once you are done.',
  input: z.object({}),
  permission: 'mixing.control',
  review: true,
  run: () => {
    clearHighlight()
    return { cleared: true }
  },
})
