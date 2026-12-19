import { z } from 'zod'

import { MixingNotFoundError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { cachedUiFrame } from '../../question-ui/custom/customUiCache'

export const appUiHtmlTool = defineTool({
  name: 'app_ui_html',
  description:
    'An agent-made component of a question or a chat, compiled, for the app to show in a sandboxed frame (sandbox="allow-scripts", the HTML as srcdoc).',
  input: z.object({
    hash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .describe("The component's hash, from its chat item"),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ hash }) => {
    const frame = cachedUiFrame(hash)
    if (frame === undefined) {
      throw new MixingNotFoundError(
        'This component is no longer kept: ask the agent to show it again.',
      )
    }
    return { html: frame.html }
  },
})
