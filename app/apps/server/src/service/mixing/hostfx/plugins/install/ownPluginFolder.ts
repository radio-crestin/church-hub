import { join } from 'node:path'

import { getDataDir } from '../../../../../utils/paths'

/**
 * Where the plug-ins installed from Church Hub go: its own folder, searched
 * besides the standard ones, never a system folder
 * (CHURCH_HUB_HOSTFX_PLUGINS_DIR in tests: one per test server).
 */
export function ownPluginFolder(): string {
  return (
    process.env.CHURCH_HUB_HOSTFX_PLUGINS_DIR ||
    join(getDataDir(), 'mixing', 'hostfx', 'plugins')
  )
}
