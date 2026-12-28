import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { obsFolder } from './obsFolder'
import type { ObsServerFile } from './types'

/** The file this computer's OBS keeps its WebSocket server in; null: no OBS was ever opened here. */
export function obsServerFile(): ObsServerFile | null {
  const folder = obsFolder()
  if (!folder) return null
  const json = join(folder, 'plugin_config', 'obs-websocket', 'config.json')
  // Written from obs-websocket 5.5 on, which moves an older OBS's section there when it first starts.
  if (existsSync(json)) return { path: json, kind: 'json' }
  return { path: join(folder, 'global.ini'), kind: 'ini' }
}
