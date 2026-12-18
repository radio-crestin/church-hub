import { z } from 'zod'

import { getCaptureSetup } from '../../capture/getCaptureSetup'
import { nextStep } from '../../capture/nextStep'
import { setupIdInput } from '../../capture/schemas'
import { setupWarnings } from '../../capture/setupWarnings'
import { defineTool } from '../../mcp/defineTool'

export const captureGetSetupTool = defineTool({
  name: 'capture_get_setup',
  description:
    "One capture setup (by id, name, or a name it had): the mic, its calibration, the route, the console input and whether it is configured (and which change sets did it), the computer's device and channel, with warnings and the next step.",
  input: z.object({ setupId: setupIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ setupId }) => {
    const setup = getCaptureSetup(setupId)
    return { setup, warnings: setupWarnings(setup), next: nextStep(setup) }
  },
})
