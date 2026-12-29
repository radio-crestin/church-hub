import { z } from 'zod'

import { readAgentPaneLayout } from '../../agents/pane/readAgentPaneLayout'
import { defineTool } from '../../mcp/defineTool'

export const agentPaneLayoutTool = defineTool({
  name: 'agent_pane_layout',
  description:
    "How the guides beside Mixer › Agents is laid out on this computer: its sections (playbooks: the Sunday's checklist; changes: what agents changed, with Undo; pages: the pages agents made) in the order they show, each one's place (top, or bottom: a half of its own under the top), open or collapsed, shown or hidden.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => readAgentPaneLayout(),
})
