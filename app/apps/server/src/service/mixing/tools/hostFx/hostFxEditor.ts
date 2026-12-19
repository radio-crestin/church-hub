import { z } from 'zod'

import { effectIdArg, effectSlotIdArg } from './effectSchemas'
import { MixingInputError } from '../../console/mixingErrors'
import { hostedEffect } from '../../hostfx/chain/hostedEffect'
import { callEngine } from '../../hostfx/engine/callEngine'
import type { EngineStatus } from '../../hostfx/engine/statusTypes'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { savedSlot } from '../../hostfx/slots/savedSlot'
import { defineTool } from '../../mcp/defineTool'

export const hostFxEditorTool = defineTool({
  name: 'host_fx_editor',
  description:
    "Open (or close) an installed plug-in's own window on this computer's screen, for the user to see or adjust it by hand. " +
    'Only for an effect running an installed plug-in that has a window.',
  input: z.object({
    slotId: effectSlotIdArg,
    effectId: effectIdArg,
    open: z.boolean().optional().describe('false closes it (default: open)'),
  }),
  permission: 'mixing.control',
  run: async ({ slotId, effectId, open }) => {
    const effect = hostedEffect(savedSlot(activeConsoleId(), slotId), effectId)
    const status = (await callEngine('fx.status', {})) as EngineStatus
    const hosted = status.slots
      .find((s) => s.id === slotId)
      ?.effects.find((e) => e.id === effect.id)?.hosted
    const name = hosted?.name ?? effect.effect
    if (hosted?.loaded && !hosted.loaded.hasEditor) {
      throw new MixingInputError(
        `${name} has no window of its own: host_fx_params lists its settings.`,
      )
    }
    const opening = open ?? true
    await callEngine('fx.pluginEditor', {
      slot: slotId,
      effect: effect.id,
      open: opening,
    })
    return {
      slotId,
      effectId: effect.id,
      plugin: name,
      editorOpen: opening,
      note: opening
        ? `${name}'s window is open on this computer's screen.`
        : `${name}'s window is closed.`,
    }
  },
})
