import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import {
  getPlaybook,
  launchPrompt,
  RUN_RULES,
  toPlaybookSummary,
} from '../../playbooks'

export const getPlaybookTool = defineTool({
  name: 'get_playbook',
  description:
    'Read a playbook to follow it: its markdown, its parsed steps, the rules for running it (howToRun) and the prompt a person pastes into an agent to start it (launchPrompt).',
  input: z.object({
    id: z
      .string()
      .describe('Playbook id from list_playbooks, e.g. "line-check"'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ id }) => {
    const detail = getPlaybook(id)
    return {
      ...toPlaybookSummary(detail),
      steps: detail.playbook.steps,
      markdown: detail.markdown,
      howToRun: RUN_RULES,
      launchPrompt: launchPrompt(detail),
    }
  },
})
