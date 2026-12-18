import { join } from 'node:path'

import { getDataDir } from '../../../../../utils/paths'

/** Where the plug-ins installed from Church Hub go: its own folder, searched besides the standard ones, never a system folder. */
export function ownPluginFolder(): string {
  return join(getDataDir(), 'mixing', 'hostfx', 'plugins')
}
