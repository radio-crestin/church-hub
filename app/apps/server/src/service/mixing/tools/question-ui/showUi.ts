import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { questionUiSchema } from '../../question-ui/schemas/questionUiSchema'
import { showInChat } from '../../terminals/chat/showInChat'

export const showUiTool = defineTool({
  name: 'show_ui',
  description:
    "Show the user a component in their Church Hub chat to explain what words can't: where and how to place a mic (mic-placement, drawn from the top and the side), a stage layout, the mixer's own controls as a picture of values that changes nothing (eq-curve, knob, dynamics, strip, geq, ringout; before → after, or `of: \"channel:3\"` for the console as it is now), a level target, a before/after table, a checklist, or your own small TSX + Tailwind component (custom). It asks nothing: to ask, use ask_user with a `ui`. The know-how prompt `question-ui` has an example of each. When you aren't in a Church Hub chat (shown: false), explain in words.",
  input: z.object({
    text: z
      .string()
      .max(1000)
      .default('')
      .describe('What you say with it, shown above it'),
    ui: questionUiSchema,
  }),
  permission: 'mixing.view',
  review: true,
  run: (input, caller) => showInChat(input, caller),
})
