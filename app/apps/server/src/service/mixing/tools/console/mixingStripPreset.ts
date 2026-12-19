import { STRIP_PRESET_IDS } from '@church-hub/mixer-osc/presets'
import { z } from 'zod'

import { mixerArg, reasonArg, stripKeyArg } from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { applyStripPreset } from '../applyStripPreset'

export const mixingStripPresetTool = defineTool({
  name: 'mixing_strip_preset',
  description: `X AIR Edit's module presets on a strip, as one change (one Undo): a gate preset (gate:kick, gate:snare, gate:acoustic, gate:vocal), a compressor preset (dyn:kick, dyn:snare, dyn:bass, dyn:vocal), or eq:reset (every EQ band flat, at X AIR Edit's starting frequencies; the EQ's on switch stays). A starting point to fine-tune with mixing_gate, mixing_compressor or mixing_eq. ${WRITE_RULES}`,
  input: z.object({
    target: stripKeyArg,
    preset: z.enum(STRIP_PRESET_IDS),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ target, preset, reason, mixer }, caller) =>
    applyStripPreset(
      stripTargetOf(target),
      preset,
      writerOf(caller, reason ?? null, mixer),
    ),
})
