import { statSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { z } from 'zod'

import { describeCatalog } from './describeCatalog'
import { MixingInputError } from '../../console/mixingErrors'
import { scanPlugins } from '../../hostfx/plugins/scanPlugins'
import { readHostFxSettings } from '../../hostfx/settings/readHostFxSettings'
import { requireAdmin } from '../../hostfx/settings/requireAdmin'
import { requirePluginsAllowed } from '../../hostfx/settings/requirePluginsAllowed'
import { upsertHostFxSettings } from '../../hostfx/settings/upsertHostFxSettings'
import { defineTool } from '../../mcp/defineTool'
import { text } from '../../planText/planText'

/** A folder on this computer that exists, as an absolute path. */
function existingFolder(path: string): string {
  const folder = resolve(path)
  if (
    !isAbsolute(path) ||
    !statSync(folder, { throwIfNoEntry: false })?.isDirectory()
  ) {
    throw new MixingInputError(
      `"${path}" isn't a folder on this computer: give its full path.`,
      text('refused.pluginFolder', { path }),
    )
  }
  return folder
}

export const hostFxPluginFoldersTool = defineTool({
  name: 'host_fx_plugin_folders',
  description:
    'Adds or removes a folder on this computer the plug-in scan searches, besides the standard VST3 and CLAP folders and ' +
    "Church Hub's own (where the app's Install a plug-in puts them): for plug-ins kept somewhere else. Then scans " +
    '(up to 60 s) and returns the catalog as host_fx_plugins does. Administrator only, once installed plug-ins are allowed.',
  input: z.object({
    add: z
      .string()
      .min(1)
      .optional()
      .describe('A folder to search, by its full path'),
    remove: z.string().min(1).optional().describe('A folder added before'),
  }),
  permission: 'mixing.setup',
  run: async ({ add, remove }, caller) => {
    requireAdmin(
      caller,
      'choose where plug-ins are searched (it runs their code)',
    )
    requirePluginsAllowed()
    const folders = readHostFxSettings().pluginFolders.filter(
      (folder) => folder !== remove,
    )
    const added = add ? existingFolder(add) : null
    upsertHostFxSettings({
      pluginFolders:
        added && !folders.includes(added) ? [...folders, added] : folders,
    })
    return describeCatalog(await scanPlugins(false))
  },
})
