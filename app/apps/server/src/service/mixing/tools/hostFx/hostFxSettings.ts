import { z } from 'zod'

import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { requireAdmin } from '../../hostfx/settings/requireAdmin'
import { upsertHostFxSettings } from '../../hostfx/settings/upsertHostFxSettings'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'

export const hostFxSettingsTool = defineTool({
  name: 'host_fx_settings',
  description:
    "Host FX's setting on this computer: pluginsAllowed (whether the user's installed VST3/CLAP plug-ins may be scanned and " +
    "run in Host FX chains at all; they are other companies' code, so it is off until an administrator turns it on). Omit it " +
    'to read it (canAllow: whether this caller may turn it on). Only an administrator turns it on; mixing.setup turns it off.',
  input: z.object({
    pluginsAllowed: z
      .boolean()
      .optional()
      .describe('Allow installed plug-ins; omitted: unchanged'),
  }),
  permission: 'mixing.view',
  run: ({ pluginsAllowed }, caller) => {
    const canAllow = caller.kind === 'user' && caller.admin
    if (pluginsAllowed === undefined)
      return { ...readHostFxSettings(), canAllow }
    if (pluginsAllowed) requireAdmin(caller, 'allow installed plug-ins')
    else requirePermission(caller, 'mixing.setup', 'Turning plug-ins off')
    return { ...upsertHostFxSettings({ pluginsAllowed }), canAllow }
  },
})
