import { z } from 'zod'

import { EFFECT_CATEGORIES } from './effectSchemas'
import { installedSection } from './installedSection'
import { describeEffects } from '../../hostfx/effects/describeEffects'
import { defineTool } from '../../mcp/defineTool'

export const hostFxEffectsTool = defineTool({
  name: 'host_fx_effects',
  description:
    "The effects the computer's audio engine runs in Host FX slots, on the console's USB audio. They sound better than the " +
    "console's built-in FX (Dattorro plate, FDN hall and drum room, tempo delay with ducking, slapback, clean bus compressor, " +
    'LA-2A-style vocal opto, de-esser, true-peak limiter, oversampled tape/console saturation, vocal doubler/chorus, speech ' +
    'levelling, denoise and voice isolation; and 13 Airwindows effects, ids aw-…: compressors, de-esser, transient shaper, ' +
    'console, tape, tube, air and tone EQ, plate, ambient and natural reverbs, doubler). Per effect: id, useFor (situations), ' +
    'notes (how to use it live: when, starting points, pitfalls), source (where it comes from, its licence), parameters (range ' +
    'and unit or choices, and what each does; meters are read-only) and presets for live use with what they set. Works without ' +
    "the engine running. `installed`: the user's own VST3/CLAP effect plug-ins (id, name, vendor, format, category) once an " +
    'administrator allowed and scanned them; they go in chains like the built-ins (host_fx_plugins for more). To find the effect for a situation: host_fx_find.',
  input: z.object({
    category: z
      .enum(EFFECT_CATEGORIES)
      .optional()
      .describe('Only this kind of effect'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ category }) => {
    const { plugins, note, said } = await installedSection(category)
    return {
      effects: describeEffects(category),
      installed: { plugins, ...(note && { note, said }) },
    }
  },
})
