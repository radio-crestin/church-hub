import { z } from 'zod'

import { requirePerson } from './requirePerson'
import { defineTool } from '../../mcp/defineTool'
import { applyProposal } from '../../proposals/applyProposal'
import { dismissProposal } from '../../proposals/dismissProposal'

export const appProposalDecideTool = defineTool({
  name: 'app_proposal_decide',
  description:
    "For the app: the person's answer to an agent's proposal. `apply` takes a console backup (a console's), then writes its values on its mixer as the agent's change, " +
    'approved by the person (one change group, undone as one in Changes); `dismiss` writes nothing. Refused for a console that is not connected, for Host FX slots of another console, ' +
    "and for a change to the console's setup (routing, +48V) without `mixing.setup`.",
  input: z.object({
    id: z.string().describe('The proposal (proposal_list).'),
    decision: z.enum(['apply', 'dismiss']),
  }),
  permission: 'mixing.control',
  run: ({ id, decision }, caller) => {
    requirePerson(caller)
    return decision === 'apply'
      ? applyProposal(id, caller.userId, caller.permissions)
      : dismissProposal(id, caller.userId)
  },
})
