import { z } from 'zod'

import { getCaptureSetup } from '../../capture/getCaptureSetup'
import { nextStep } from '../../capture/nextStep'
import { setupIdInput } from '../../capture/schemas'
import { setupWarnings } from '../../capture/setupWarnings'
import { defineTool } from '../../mcp/defineTool'
import { measurementState } from '../../measure/routing/measurementState'

export const captureGetSetupTool = defineTool({
  name: 'capture_get_setup',
  description:
    "One capture setup (by id, name, or a name it had): the mic, its calibration, the route, the console input and whether it is configured (and which change sets did it), the computer's device and channel, with warnings and the next step. `measurement` says what runs on the chosen console: the measurement running now, and `leftRouting`, the test routing an interrupted measurement left on it (put back at the next connect or measurement).",
  input: z.object({ setupId: setupIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ setupId }) => {
    const setup = getCaptureSetup(setupId)
    return {
      setup,
      warnings: setupWarnings(setup),
      next: nextStep(setup),
      measurement: measurementState(),
    }
  },
})
