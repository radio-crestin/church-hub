import { z } from 'zod'

import { mixerArg } from './mixerArg'
import { atArg, insertArg } from './schemas'
import { insertOf } from '../../broadcast/config/insertOf'
import { engineNode, nodeOf } from '../../broadcast/config/nodeOf'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { callBroadcast } from '../../broadcast/engine/callBroadcast'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { builtInEffect } from '../../hostfx/effects/builtInEffect'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'

export const broadcastInsertParamsTool = defineTool({
  name: 'broadcast_insert_params',
  description:
    "One insert of the broadcast mix: its effect, each parameter's value with its range, unit and what it does, its " +
    'presets, and (while the mix runs) its meters, CPU and latency.',
  input: z.object({ mixer: mixerArg, at: atArg, insert: insertArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ mixer, at, insert }) => {
    const mixerId = virtualMixerId(mixer)
    const { config } = readBroadcast(mixerId)
    const node = nodeOf(config, at)
    const saved = insertOf(config, node, insert).insert
    const effect = builtInEffect(saved.effect)
    const live = broadcastRun().running
      ? await callBroadcast('insertParams', { node: engineNode(node), insert })
      : null
    return {
      at: node.name,
      insert: saved.id,
      effect: { id: effect.id, name: effect.name },
      preset: saved.preset,
      bypass: saved.bypass,
      params: effect.params.map((param) => ({
        ...param,
        value: saved.params[param.id] ?? param.default,
      })),
      presets: effect.presets.map((p) => ({
        name: p.name,
        description: p.description,
      })),
      live,
    }
  },
})
