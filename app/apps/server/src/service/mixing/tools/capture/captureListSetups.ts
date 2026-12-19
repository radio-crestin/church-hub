import { z } from 'zod'

import { readCaptureSetups } from '../../capture/readCaptureSetups'
import { setupNameWarnings } from '../../capture/setupNameWarnings'
import { defineTool } from '../../mcp/defineTool'

export const captureListSetupsTool = defineTool({
  name: 'capture_list_setups',
  description:
    "The saved capture setups: how the computer hears a measurement mic (the mic and its calibration, the route through a console input or an audio interface, the computer's device and channel), each with warnings when its name or id names a USB channel or input it no longer records.",
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () =>
    readCaptureSetups().map((setup) => {
      const warnings = setupNameWarnings(setup)
      return warnings.length > 0 ? { ...setup, warnings } : setup
    }),
})
