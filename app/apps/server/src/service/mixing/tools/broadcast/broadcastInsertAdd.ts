import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { atArg, paramsArg } from './schemas'
import { writeResult } from './writeResult'
import { applyBroadcastNow } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../broadcast/changes/inBroadcastTurn'
import { freshInsertId } from '../../broadcast/config/freshInsertId'
import { nodeOf, partOf } from '../../broadcast/config/nodeOf'
import { MAX_INSERTS } from '../../broadcast/defaults'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import type { Insert } from '../../broadcast/types'
import { MixingInputError } from '../../console/mixingErrors'
import { builtInEffect } from '../../hostfx/effects/builtInEffect'
import { presetValues } from '../../hostfx/effects/presetValues'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastInsertAddTool = defineTool({
  name: 'broadcast_insert_add',
  description:
    "Adds an effect to a channel's, group's, effects bus's or the Master's chain in the broadcast mix (at most 8), at a " +
    'place in it (1-based; default: last), with a preset and values. keyGroup: a group whose sum drives its sidechain ' +
    '(ducking music under speech). The running mix builds the new chain aside and swaps it in, with no gap. On air, only ' +
    'a person changes a chain.',
  input: z.object({
    mixer: mixerArg,
    at: atArg,
    effect: z
      .string()
      .min(1)
      .describe('A built-in effect id (broadcast_effects)'),
    id: z
      .string()
      .min(1)
      .optional()
      .describe("The insert's id in its chain; default the effect's id"),
    preset: z.string().min(1).optional(),
    params: paramsArg.optional(),
    position: z.number().int().min(1).optional(),
    keyGroup: z
      .string()
      .min(1)
      .optional()
      .describe('The group, by name, that keys its sidechain'),
  }),
  permission: 'mixing.control',
  run: (input, caller) =>
    inBroadcastTurn(async () => {
      const mixerId = virtualMixerId(input.mixer)
      const { config } = readBroadcast(mixerId)
      const node = nodeOf(config, input.at)
      const chain = partOf(config, node).inserts
      if (chain.length >= MAX_INSERTS) {
        throw new MixingInputError(
          `"${node.name}" has ${MAX_INSERTS} inserts already`,
        )
      }
      const effect = builtInEffect(input.effect)
      if (input.id && chain.some((i) => i.id === input.id)) {
        throw new MixingInputError(
          `"${node.name}" has an insert "${input.id}" already`,
        )
      }
      const keyGroup =
        input.keyGroup === undefined
          ? null
          : config.groups.findIndex(
              (g) => g.name.toLowerCase() === input.keyGroup?.toLowerCase(),
            )
      if (keyGroup !== null && keyGroup < 0) {
        throw new MixingInputError(`No group "${input.keyGroup}" to key from`)
      }
      const preset = input.preset ? presetValues(effect, input.preset) : null
      const added: Insert = {
        id: input.id ?? freshInsertId(chain, effect.id),
        effect: effect.id,
        preset: preset?.preset ?? null,
        params: { ...preset?.values, ...input.params },
        bypass: false,
        keyGroup,
      }
      const next = [...chain]
      next.splice((input.position ?? chain.length + 1) - 1, 0, added)
      const result = await applyBroadcastNow({
        ...broadcastWriter(caller, `Added ${effect.name}`),
        changes: [
          {
            target: broadcastTarget(mixerId, node),
            param: 'inserts',
            value: JSON.stringify(next),
          },
        ],
      })
      return {
        ...writeResult(result),
        added: added.id,
        chain: partOf(readBroadcast(mixerId).config, node).inserts,
      }
    }),
})
