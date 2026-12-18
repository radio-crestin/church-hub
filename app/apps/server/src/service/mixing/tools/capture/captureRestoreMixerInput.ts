import { z } from 'zod'

import { restoreMixerInput } from '../../capture/mixer/restoreMixerInput'
import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'

export const captureRestoreMixerInputTool = defineTool({
  name: 'capture_restore_mixer_input',
  description:
    "Put back exactly what capture_configure_mixer_input changed (phantom, gain, the channel's name and processing, its main and sends, the USB routing), every configure of the setup undone through the change log as one undo. A value someone moved since is refused (`changed_since`, with what the console has now) unless forced.",
  input: z.object({
    setupId: setupIdInput,
    force: z
      .boolean()
      .default(false)
      .describe(
        'Put back even the values moved since: only when the user agrees',
      ),
  }),
  permission: 'mixing.control',
  run: ({ setupId, force }, caller) =>
    restoreMixerInput(setupId, {
      force,
      userId: caller.userId,
      agent: caller.agent,
    }),
})
