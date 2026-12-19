import { z } from 'zod'

import { installedSection } from './installedSection'
import { findEffects } from '../../hostfx/effects/findEffects'
import { findPlugins } from '../../hostfx/plugins/findPlugins'
import { defineTool } from '../../mcp/defineTool'

export const hostFxFindTool = defineTool({
  name: 'host_fx_find',
  description:
    'Which host effect and preset suit a situation, best first: "lead vocal reverb for a ballad", "the singer is too sibilant", ' +
    '"drums sound disconnected", "the livestream is too quiet", "make two backing singers sound like more". Each with the ' +
    "preset that fits, the situations it matched and its notes. While the engine runs, also searches the user's installed " +
    'VST3/CLAP plug-ins by name, vendor, kind and features ("valhalla plate on the vocal": a plug-in named in the request ' +
    'comes first), marked `installed: true` with their effect id, vendor and format. Then add it (host_fx_add) or change an ' +
    'effect (host_fx_set).',
  input: z.object({
    situation: z
      .string()
      .min(2)
      .describe(
        'The situation or problem, in words; may name a plug-in or vendor',
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .max(30)
      .optional()
      .describe('How many (default 3)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ situation, limit }) => {
    const { catalog, note } = await installedSection()
    const builtIn = findEffects(situation, 30).map((s) => ({
      ...s,
      installed: false,
    }))
    const plugins = catalog?.available
      ? findPlugins(catalog.plugins, situation, 30)
      : []
    // On a tie the built-in effect comes first: it has notes and presets for live use.
    const found = [...builtIn, ...plugins]
      .sort((a, b) => b.score - a.score)
      .slice(0, limit ?? 3)
    return {
      found,
      ...(!found.length && {
        hint: 'Nothing matched: try the instrument or problem in other words, or read host_fx_effects.',
      }),
      ...(note && { note }),
    }
  },
})
