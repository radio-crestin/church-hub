import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { sceneVersion } from '../../console/sceneVersions'
import { defineTool } from '../../mcp/defineTool'
import { waitForMixerChange } from '../waitForMixerChange'
import { watchSceneSince } from '../watchSceneSince'

export const oscWatchSceneTool = defineTool({
  name: 'osc_watch_scene',
  description:
    'Waits until the console changes (on the desk, in another app such as X32-Edit, or from Church Hub) after `since` (the `version` of osc_get_scene or an earlier watch), then returns the strips that changed (`strips`), the other blocks that changed (`targets`: "channel:3" when its EQ moved) and the new `version` to pass next time. Changes made between two calls come back at once, none is lost; `full: true` means `strips` is every strip (the version was too old). Without `since`, it returns only the next change. Returns with none after `waitMs` if nothing changed.',
  input: z.object({
    deviceId: deviceIdArg,
    since: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('The version you have (osc_get_scene or the last watch)'),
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
  run: async ({ deviceId, since, waitMs }) => {
    checkDeviceId(deviceId)
    if (since !== undefined) return watchSceneSince(since, waitMs)
    const changes = await waitForMixerChange(waitMs)
    return { version: sceneVersion(), ...changes }
  },
})
