import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { MIXER_KINDS } from '../../mixers/mixerKinds'
import { questionUiSchema } from '../../question-ui/schemas/questionUiSchema'
import { uiAnswers } from '../../question-ui/uiAnswers'
import { askInChat } from '../../terminals/chat/askInChat'

export const askUserTool = defineTool({
  name: 'ask_user',
  description:
    "Ask the user something they must do or decide, as a card in their Church Hub chat with your options and a box for their own answer; Church Hub also tells them wherever they are in the app. Give the playbook, step and mixer it is about when there is one. After asking, end your turn: the answer comes as the user's next message. Add a `ui` to show what words can't (where and how to place a mic, a stage, the mixer's own controls as a picture (eq-curve, knob, dynamics, strip, geq, ringout), a level, cards, a slider, a checklist, or your own small TSX + Tailwind component): a ui that answers (choice-cards, number, checklist, custom, stage-position with pick) needs no options. When you aren't in a Church Hub chat (asked: false), ask in your own chat instead.",
  input: z
    .object({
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
        .max(4)
        .default([])
        .describe('2–4 options; none when the ui answers'),
      ui: questionUiSchema.optional(),
      multiSelect: z.boolean().default(false),
      playbookId: z.string().optional(),
      step: z.number().int().min(1).optional(),
      mixer: z
        .enum(MIXER_KINDS)
        .optional()
        .describe(
          "The mixer the answer acts on: the console or Church Hub's virtual mixer",
        ),
    })
    .refine((input) => input.options.length >= 2 || uiAnswers(input.ui), {
      message:
        'Give 2–4 options, or a ui that answers (choice-cards, number, checklist, custom, stage-position with pick).',
      path: ['options'],
    }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) => askInChat(input, caller),
})
