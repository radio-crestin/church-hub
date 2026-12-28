import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { broadcastStatus } from '../../broadcast/engine/broadcastStatus'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastProfileSetTool = defineTool({
  name: 'broadcast_profile_set',
  description:
    'Holds a profile on the broadcast mix by hand, or (null or "auto") lets the rules pick again: the OBS scene first, ' +
    'then what it hears. Chosen by hand, it also switches on the inputs of this computer that it has on air and someone ' +
    'had switched off; the rules never do.',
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
      const { channels, profiles } = readBroadcast(mixerId).config
      const chosen = profiles.find((p) => p.name === name)
      if (name !== 'auto' && !chosen) {
        throw new MixingInputError(
          `No profile "${name}" (there are: ${profiles.map((p) => p.name).join(', ') || 'none'})`,
        )
      }
      const changes: BroadcastValue[] = [
        {
          target: broadcastTarget(mixerId),
          param: 'manualProfile',
          value: name,
        },
      ]
      // They have only On and Off: one switched off for another profile would stay silent in this one.
      channels.forEach((channel, index) => {
        const isOn = chosen?.channels.some(
          (c) => c.on && c.name === channel.name,
        )
        if (!isOn || !channel.device || channel.follow !== 'alwaysOff') return
        const at = { node: 'channel', name: channel.name, index } as const
        changes.push({
          target: broadcastTarget(mixerId, at),
          param: 'follow',
          value: 'alwaysOn',
        })
      })
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes,
      })
      const status = await broadcastStatus(mixerId)
      return {
        ...writeResult(result),
        profile: status.profile ?? { manual: name === 'auto' ? null : name },
      }
    }),
})
