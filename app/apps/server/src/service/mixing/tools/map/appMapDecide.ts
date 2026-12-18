import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { decideHighlight } from '../../map/decideHighlight'
import { defineTool } from '../../mcp/defineTool'

export const appMapDecideTool = defineTool({
  name: 'app_map_decide',
  description:
    "The person's answer to an agent's proposal in Map mode: apply its values (logged as the agent's change, approved by the person) or dismiss them. " +
    'Only a person decides: an agent waits for their answer with map_status.',
  input: z.object({
    id: z.string().describe('The highlight (map_status).'),
    decision: z.enum(['apply', 'dismiss']),
  }),
  permission: 'mixing.control',
  run: ({ id, decision }, caller) => {
    // Applying releases what the person holds by hand, so an agent deciding
    // its own proposal would get past the hold.
    if (caller.kind === 'agent') {
      throw new MixingInputError(
        'Only the person at Church Hub applies or dismisses a proposal: wait for their answer with map_status.',
      )
    }
    return decideHighlight(id, decision, caller.userId)
  },
})
