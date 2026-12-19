import { z } from 'zod'

import { renderState } from '../../broadcast/render/renderState'
import { defineTool } from '../../mcp/defineTool'

export const broadcastRenderStatusTool = defineTool({
  name: 'broadcast_render_status',
  description:
    "The broadcast mix's render (broadcast_render): its progress while it runs, then its report or why it failed, and " +
    'where its master and excerpts are.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => renderState(),
})
