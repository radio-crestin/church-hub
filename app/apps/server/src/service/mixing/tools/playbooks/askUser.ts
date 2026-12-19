import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { MIXER_KINDS } from '../../mixers/mixerKinds'
import { askInChat } from '../../terminals/chat/askInChat'

export const askUserTool = defineTool({
  name: 'ask_user',
  description:
    "Ask the user something they must do or decide, as a card in their Church Hub chat with your options and a box for their own answer; Church Hub also tells them wherever they are in the app. Give the playbook, step and mixer it is about when there is one. After asking, end your turn: the answer comes as the user's next message. When you aren't in a Church Hub chat (asked: false), ask in your own chat instead.",
  input: z.object({
    question: z.string().min(1).max(500).describe('One clear question'),
    header: z
      .string()
      .max(40)
      .optional()
      .describe('A short label for the card ("Phantom power")'),
    options: z
      .array(
        z.object({
          label: z
            .string()
            .min(1)
            .max(80)
            .describe('The recommended one first, ending in "(Recommended)"'),
          description: z
            .string()
            .max(200)
            .default('')
            .describe('Its trade-off, one line'),
        }),
      )
      .min(2)
      .max(4),
    multiSelect: z.boolean().default(false),
    playbookId: z.string().optional(),
    step: z.number().int().min(1).optional(),
    mixer: z
      .enum(MIXER_KINDS)
      .optional()
      .describe(
        "The mixer the answer acts on: the console or Church Hub's virtual mixer",
      ),
  }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) => askInChat(input, caller),
})
