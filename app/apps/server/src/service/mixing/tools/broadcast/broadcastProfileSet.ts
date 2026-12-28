import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastProfileSetTool = defineTool({
  name: 'broadcast_profile_set',
  description:
    'Holds a profile on the broadcast mix by hand, or (null or "auto") lets the rules pick again: the OBS scene first, ' +
    'then what it hears.',
  input: z.object({
    mixer: mixerArg,
    profile: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe('A profile by name; null or "auto": automatic'),
  }),
  permission: 'mixing.control',
  run: ({ mixer, profile }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const name = profile && profile !== 'auto' ? profile : 'auto'
      const { profiles } = readBroadcast(mixerId).config
      if (name !== 'auto' && !profiles.some((p) => p.name === name)) {
        throw new MixingInputError(
          `No profile "${name}" (there are: ${profiles.map((p) => p.name).join(', ') || 'none'})`,
        )
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes: [
          {
            target: broadcastTarget(mixerId),
            param: 'manualProfile',
            value: name,
          },
        ],
      })
      const status = await broadcastStatus(mixerId)
      return {
        ...writeResult(result),
        profile: status.profile ?? { manual: name === 'auto' ? null : name },
      }
    }),
})
