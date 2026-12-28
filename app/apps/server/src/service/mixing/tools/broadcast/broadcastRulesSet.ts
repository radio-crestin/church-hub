import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { detectShape, rulesShape } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastRulesSetTool = defineTool({
  name: 'broadcast_rules_set',
  description:
    'The rules that pick a broadcast mix profile: OBS scene → profile, and what it hears (speech, song, prayer) → ' +
    "profile; and detection: on or off, which channels are the preacher's, the team's and the room's, and its " +
    'thresholds. Given parts replace the saved ones; the rest stay.',
  input: z.object({
    mixer: mixerArg,
    scenes: rulesShape.shape.scenes.optional(),
    modes: rulesShape.shape.modes.optional(),
    detect: detectShape.partial().optional(),
  }),
  permission: 'mixing.control',
  run: ({ mixer, scenes, modes, detect }, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(mixer)
      const { config } = readBroadcast(mixerId)
      const target = broadcastTarget(mixerId)
      const changes: BroadcastValue[] = []
      if (scenes || modes) {
        const rules = {
          scenes: scenes ?? config.rules.scenes,
          modes: modes ?? config.rules.modes,
        }
        changes.push({ target, param: 'rules', value: JSON.stringify(rules) })
      }
      if (detect) {
        changes.push({
          target,
          param: 'detect',
          value: JSON.stringify({ ...config.detect, ...detect }),
        })
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null),
        changes,
      })
      const now = readBroadcast(mixerId).config
      return { ...writeResult(result), rules: now.rules, detect: now.detect }
    }),
})
