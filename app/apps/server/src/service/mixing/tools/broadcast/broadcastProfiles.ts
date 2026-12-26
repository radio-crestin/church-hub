import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastProfilesTool = defineTool({
  name: 'broadcast_profiles',
  description:
    "The broadcast mix's profiles (which channels each turns on or off, the insert values it sets), the rules that pick " +
    'one (OBS scene → profile, what it hears → profile), the detection settings, and now: the profile on and why, and ' +
    'what it hears (while it runs).',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ mixer }) => {
    const mixerId = virtualMixerId(mixer)
    const { config, live } = readBroadcast(mixerId)
    const status = await broadcastStatus(mixerId)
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
