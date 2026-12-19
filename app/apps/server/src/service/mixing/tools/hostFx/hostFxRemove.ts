import { z } from 'zod'

import { effectSlotIdArg } from './effectSchemas'
import { removeEffect } from '../../hostfx/chain/removeEffect'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const hostFxRemoveTool = defineTool({
  name: 'host_fx_remove',
  description:
    "Remove one effect from a Host FX slot's chain: it fades out of the audio engine; with the last one the engine stops the " +
    "slot. The slot's console routing stays: host_fx_routing_remove puts that back.",
  input: z.object({
    slotId: effectSlotIdArg,
    effectId: z
      .string()
      .min(1)
      .describe("The effect's id in the chain (host_fx_slots lists them)"),
  }),
  permission: 'mixing.control',
  run: ({ slotId, effectId }, caller) =>
    removeEffect(slotId, effectId, writerOf(caller, null)),
})
