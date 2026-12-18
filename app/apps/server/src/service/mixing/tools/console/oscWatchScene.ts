import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { waitForMixerChange } from '../waitForMixerChange'

export const oscWatchSceneTool = defineTool({
  name: 'osc_watch_scene',
  description:
    'Waits until the console changes (on the desk, in another app such as X32-Edit, or from Church Hub), then returns the strips that changed (`strips`) and the other blocks that changed (`targets`: "channel:3" when its EQ moved). Returns with none after `waitMs` if nothing changed.',
  input: z.object({
    deviceId: deviceIdArg,
    waitMs: z
      .number()
      .int()
      .min(0)
      .max(25_000)
      .default(20_000)
      .describe('How long to wait for a change, ms'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, waitMs }) => {
    checkDeviceId(deviceId)
    return waitForMixerChange(waitMs)
  },
})
