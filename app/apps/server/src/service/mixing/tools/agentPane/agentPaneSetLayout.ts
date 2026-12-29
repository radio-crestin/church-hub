import { z } from 'zod'

import {
  AGENT_PANE_SECTIONS,
  agentPaneSectionSchema,
} from '../../agents/pane/agentPaneLayout'
import { upsertAgentPaneLayout } from '../../agents/pane/upsertAgentPaneLayout'
import { defineTool } from '../../mcp/defineTool'

export const agentPaneSetLayoutTool = defineTool({
  name: 'agent_pane_set_layout',
  description:
    "Lay out the guides beside Mixer › Agents for what matters to the person now: open the playbooks while they set up, put the changes in the bottom half during the service, collapse or hide what they don't need. The pane changes on screen at once and stays so on this computer until changed again. Never touches the console.",
  input: z.object({
    sections: z
      .array(
        agentPaneSectionSchema.partial().extend({
          id: z.enum(AGENT_PANE_SECTIONS),
        }),
      )
      .max(AGENT_PANE_SECTIONS.length)
      .optional()
      .describe(
        'What changes in each section named; the others stay as they are',
      ),
    order: z
      .array(z.enum(AGENT_PANE_SECTIONS))
      .max(AGENT_PANE_SECTIONS.length)
      .optional()
      .describe(
        'The new order of the sections, top first; those left out follow in theirs',
      ),
    reset: z
      .boolean()
      .optional()
      .describe(
        'Back to the default first (proposals and playbooks on top; changes and the collapsed pages below)',
      ),
  }),
  permission: 'mixing.view',
  review: true,
  run: (change) => upsertAgentPaneLayout(change),
})
