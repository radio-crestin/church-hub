import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import {
  playbookAuthor,
  toPlaybookSummary,
  updatePlaybook,
  updatePlaybookStep,
} from '../../playbooks'

const stepPatch = z.object({
  number: z
    .number()
    .int()
    .min(1)
    .describe('Step number (1-based). steps + 1 appends a step'),
  title: z.string().optional(),
  agent: z.string().optional().describe('What the agent does'),
  user: z
    .string()
    .nullable()
    .optional()
    .describe('What the user must do; null removes it'),
  notes: z.string().nullable().optional(),
  insert: z
    .boolean()
    .optional()
    .describe('Insert a new step at this number, shifting the rest down'),
  remove: z.boolean().optional().describe('Remove this step'),
})

export const updatePlaybookTool = defineTool({
  name: 'update_playbook',
  description:
    "Change a playbook, only when the user asked for the change and confirmed it. Pass the whole markdown, or one step to change, add (number = steps + 1, or insert: true) or remove. Changing a built-in saves the user's customized copy; the shipped version stays available through Reset in Church Hub.",
  input: z.object({
    id: z.string().describe('Playbook id'),
    markdown: z.string().optional().describe('The whole new playbook'),
    step: stepPatch.optional(),
  }),
  permission: 'mixing.control',
  run: ({ id, markdown, step }, caller) => {
    const author = playbookAuthor(caller)
    if (markdown !== undefined && step === undefined) {
      return toPlaybookSummary(updatePlaybook(id, markdown, author))
    }
    if (step !== undefined && markdown === undefined) {
      return toPlaybookSummary(updatePlaybookStep(id, step, author))
    }
    throw new MixingInputError('Pass either markdown or step')
  },
})
