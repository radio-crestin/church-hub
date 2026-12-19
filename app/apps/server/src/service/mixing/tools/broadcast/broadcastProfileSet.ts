import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { writeResult } from './writeResult'
import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

export const broadcastProfileSetTool = defineTool({
  name: 'broadcast_profile_set',
  description:
    'Holds a profile on the broadcast mix by hand, or (null or "auto") lets the rules pick again: the OBS scene first, ' +
    'then what it hears.',
  input: z.object({
    profile: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe('A profile by name; null or "auto": automatic'),
  }),
  permission: 'mixing.control',
  run: async ({ profile }, caller) => {
    const name = profile && profile !== 'auto' ? profile : 'auto'
    const { profiles } = readBroadcast().config
    if (name !== 'auto' && !profiles.some((p) => p.name === name)) {
      throw new MixingInputError(
        `No profile "${name}" (there are: ${profiles.map((p) => p.name).join(', ') || 'none'})`,
      )
    }
    const result = await applyBroadcastTracked({
      ...broadcastWriter(caller, null),
      changes: [
        { target: broadcastTarget(), param: 'manualProfile', value: name },
      ],
    })
    const status = await broadcastStatus()
    return {
      ...writeResult(result),
      profile: status.profile ?? { manual: name === 'auto' ? null : name },
    }
  },
})
