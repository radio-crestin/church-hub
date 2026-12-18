import { z } from 'zod'

import { describeCatalog } from './describeCatalog'
import { callEngine } from '../../hostfx/engine/callEngine'
import { uninstallPlugin } from '../../hostfx/plugins/install/uninstallPlugin'
import { installedPlugins } from '../../hostfx/plugins/installedPlugins'
import { SCAN_MS, scanPlugins } from '../../hostfx/plugins/scanPlugins'
import type { CatalogView } from '../../hostfx/plugins/types'
import { requireAdmin } from '../../hostfx/settings/requireAdmin'
import { requirePluginsAllowed } from '../../hostfx/settings/requirePluginsAllowed'
import { defineTool } from '../../mcp/defineTool'

const PLUGIN_CATEGORIES = [
  'reverb',
  'delay',
  'dynamics',
  'eq',
  'color',
  'modulation',
  'utility',
  'other',
] as const

export const hostFxPluginsTool = defineTool({
  name: 'host_fx_plugins',
  description:
    "The user's own installed VST3 and CLAP plug-ins the app can run in Host FX chains (effects only by default): effect id " +
    '(vst3:… / clap:…), name, vendor, format, category, features; the plug-ins it blocked (crashed or hung while scanned) with ' +
    "why; the folders searched; the scan's state. Plug-ins are found only by a scan, never at start. `rescan` looks for new and " +
    'changed plug-ins and waits for the scan (up to 60 s); `force` probes every plug-in again; `unblock` (a blocked path) lets ' +
    "the next scan try it again: these run other companies' code, so only an administrator may, once installed plug-ins are " +
    'allowed (host_fx_settings). `uninstall` (an effect id) deletes a plug-in installed from Church Hub (`removable`; the ' +
    "app's Install a plug-in puts .vst3, .clap and .zip files in Church Hub's own folder, `own` in folders) once no chain " +
    'plays it (administrator); host_fx_plugin_folders adds folders to search. Use one: host_fx_add or host_fx_set with its id or name.',
  input: z.object({
    text: z
      .string()
      .min(1)
      .optional()
      .describe(
        'Only plug-ins whose name, vendor, category or features contain this',
      ),
    category: z.enum(PLUGIN_CATEGORIES).optional(),
    all: z
      .boolean()
      .optional()
      .describe('Instruments and plug-ins without audio input too'),
    rescan: z
      .boolean()
      .optional()
      .describe(
        'Scan the plug-in folders again and wait for it (administrator)',
      ),
    force: z
      .boolean()
      .optional()
      .describe('With rescan: probe unchanged plug-ins again (administrator)'),
    unblock: z
      .string()
      .min(1)
      .optional()
      .describe(
        "A blocked plug-in's path: the next scan probes it again (administrator; add rescan: true to do it now)",
      ),
    uninstall: z
      .string()
      .min(1)
      .optional()
      .describe(
        'An effect id (vst3:… / clap:…) installed from Church Hub: deletes its plug-in and scans again (administrator)',
      ),
  }),
  permission: 'mixing.view',
  run: async (
    { text, category, all, rescan, force, unblock, uninstall },
    caller,
  ) => {
    const scanning = Boolean(rescan || force)
    if (scanning || unblock || uninstall) {
      requireAdmin(caller, 'scan for plug-ins (it runs their code)')
      requirePluginsAllowed()
    }
    if (unblock) await callEngine('fx.unblockPlugin', { path: unblock })
    const view: CatalogView | null = uninstall
      ? await uninstallPlugin(uninstall)
      : scanning
        ? await scanPlugins(Boolean(force))
        : await installedPlugins()
    if (!view) {
      return {
        allowed: false,
        count: 0,
        plugins: [],
        note: "Installed plug-ins are off on this computer: they run other companies' code. An administrator turns them on (host_fx_settings).",
      }
    }
    const note = !view.available
      ? "This build of the app can't host installed plug-ins."
      : view.scanning
        ? `Still scanning${scanning ? ` after ${SCAN_MS / 1000} s` : ''}: ask again in a moment.`
        : undefined
    return {
      allowed: true,
      ...describeCatalog(view, text, category, all),
      ...(note && { note }),
    }
  },
})
