import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { atArg, gestureArg, insertArg, paramsArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import type { BroadcastValue } from '../../broadcast/changes/types'
import { insertOf } from '../../broadcast/config/insertOf'
import { nodeOf } from '../../broadcast/config/nodeOf'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { builtInEffect } from '../../hostfx/effects/builtInEffect'
import { presetValues } from '../../hostfx/effects/presetValues'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastInsertSetTool = defineTool({
  name: 'broadcast_insert_set',
  description:
    'Adjusts one insert of the broadcast mix: preset (sets its values; the rest go to their defaults), params, bypass, ' +
    'in that order, all optional. Smoothed, no clicks; bypass crossfades. Each value is its own change on the virtual mixer.',
  input: z.object({
    mixer: mixerArg,
    at: atArg,
    insert: insertArg,
    preset: z
      .string()
      .min(1)
      .optional()
      .describe("A preset's name (broadcast_insert_params lists them)"),
    params: paramsArg.optional(),
    bypass: z
      .boolean()
      .optional()
      .describe('true: the insert passes the sound through untouched'),
    gesture: gestureArg,
  }),
  permission: 'mixing.control',
  run: (input, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(input.mixer)
      const { config } = readBroadcast(mixerId)
      const node = nodeOf(config, input.at)
      const { insert } = insertOf(config, node, input.insert)
      const effect = builtInEffect(insert.effect)
      const target = broadcastTarget(mixerId, node, insert.id)
      const changes: BroadcastValue[] = []
      if (input.preset) {
        const { preset, values } = presetValues(effect, input.preset)
        changes.push({ target, param: 'preset', value: preset })
        for (const [id, value] of Object.entries(values)) {
          changes.push({ target, param: `param/${id}`, value })
        }
      }
      for (const [id, value] of Object.entries(input.params ?? {})) {
        changes.push({ target, param: `param/${id}`, value })
      }
      if (input.bypass !== undefined) {
        changes.push({ target, param: 'bypass', value: input.bypass })
      }
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, null, input.gesture),
        changes,
      })
      const now = insertOf(
        readBroadcast(mixerId).config,
        node,
        insert.id,
      ).insert
      return { ...writeResult(result), at: node.name, insert: now }
    }),
})
