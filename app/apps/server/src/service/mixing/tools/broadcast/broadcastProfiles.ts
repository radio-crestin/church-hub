import { z } from 'zod'

import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'

export const broadcastProfilesTool = defineTool({
  name: 'broadcast_profiles',
  description:
    "The broadcast mix's profiles (which channels each turns on or off, the insert values it sets), the rules that pick " +
    'one (OBS scene → profile, what it hears → profile), the detection settings, and now: the profile on and why, and ' +
    'what it hears (while it runs).',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: async () => {
    const { config, live } = readBroadcast()
    const status = await broadcastStatus()
    return {
      now: status.running
        ? { profile: status.profile, content: status.content }
        : { profile: { manual: live.manualProfile } },
      profiles: config.profiles,
      rules: config.rules,
      detect: config.detect,
    }
  },
})
