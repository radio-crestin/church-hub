/** The app's version, as tauri.conf.json gives it to every build. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { TAURI_DIR } from './run'

export function appVersion(): string {
  const config = JSON.parse(
    readFileSync(join(TAURI_DIR, 'tauri.conf.json'), 'utf8'),
  ) as { version: string }
  return config.version
}
