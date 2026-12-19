import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listProposals } from '../../proposals/store/listProposals'

export const proposalListTool = defineTool({
  name: 'proposal_list',
  description:
    "Agents' saved proposals: every pending one (oldest first), then the newest decided ones. Each has its reason, evidence, the mixer it is for (`target`), its values, " +
    "and `status`: `pending` (the person hasn't decided), `applied` (with the change group it wrote and how many values the safety rules held back) or `dismissed`. " +
    'Never propose again what the person dismissed.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({ proposals: listProposals() }),
})
