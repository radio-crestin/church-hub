import { z } from 'zod'

import { removeCaptureSetup } from '../../capture/removeCaptureSetup'
import { setupIdInput } from '../../capture/schemas'
import { defineTool } from '../../mcp/defineTool'

export const captureRemoveSetupTool = defineTool({
  name: 'capture_remove_setup',
  description:
    'Delete a capture setup. Restore its console input first (capture_restore_mixer_input): a setup removed while configured only says which change sets put it back.',
  input: z.object({ setupId: setupIdInput }),
  permission: 'mixing.setup',
  run: ({ setupId }) => removeCaptureSetup(setupId),
})
