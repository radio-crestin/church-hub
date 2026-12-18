import { z } from 'zod'

import { decideHighlight } from '../../map/decideHighlight'
import { defineTool } from '../../mcp/defineTool'

export const appMapDecideTool = defineTool({
  name: 'app_map_decide',
  description:
    "The person's answer to an agent's proposal in Map mode: apply its values (logged as the agent's change, approved by the person) or dismiss them.",
  input: z.object({
    id: z.string().describe('The highlight (map_status).'),
    decision: z.enum(['apply', 'dismiss']),
  }),
  permission: 'mixing.control',
  run: ({ id, decision }, caller) =>
    decideHighlight(id, decision, caller.userId),
})
